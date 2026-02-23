export function parseJira(input) {
	const warnings = [];
	if (!input || input.trim() === '') {
		return { root: { type: 'root', children: [] }, warnings };
	}

	try {
		const normalized = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
		const lines = normalized.split('\n');
		const blocks = parseBlocks(lines, warnings);
		return { root: { type: 'root', children: blocks }, warnings };
	} catch (err) {
		warnings.push(`Parser error: ${err.message}`);
		return { root: { type: 'root', children: [] }, warnings };
	}
}

// ---------------------------------------------------------------------------
// Phase 1: Block Parser
// ---------------------------------------------------------------------------

const MULTILINE_MACROS = new Set(['code', 'noformat', 'quote', 'panel']);

function parseBlocks(lines, warnings) {
	const blocks = [];
	let i = 0;

	while (i < lines.length) {
		// Skip blank lines between blocks
		if (lines[i].trim() === '') {
			i++;
			continue;
		}

		// 1. Multi-line macros
		const macroResult = tryMultilineMacro(lines, i, warnings);
		if (macroResult) {
			blocks.push(macroResult.node);
			i = macroResult.nextIndex;
			continue;
		}

		// 2. Headings: h[1-6]. text
		const headingMatch = lines[i].match(/^h([1-6])\.\s+(.*)/);
		if (headingMatch) {
			const depth = parseInt(headingMatch[1], 10);
			const content = headingMatch[2];
			blocks.push({
				type: 'heading',
				depth,
				children: parseInline(content, warnings),
			});
			i++;
			continue;
		}

		// 3. List items
		const listMatch = lines[i].match(/^([*#]+)\s/);
		if (listMatch) {
			const topMarker = lines[i][0];
			const listLines = [];
			while (i < lines.length && /^[*#]+\s/.test(lines[i]) && lines[i][0] === topMarker) {
				listLines.push(lines[i]);
				i++;
			}
			const listNode = buildListTree(listLines, warnings);
			blocks.push(listNode);
			continue;
		}

		// 4. Table rows
		if (lines[i].startsWith('|') || lines[i].startsWith('||')) {
			const tableLines = [];
			while (i < lines.length && (lines[i].startsWith('|') || lines[i].startsWith('||'))) {
				tableLines.push(lines[i]);
				i++;
			}
			blocks.push(buildTable(tableLines, warnings));
			continue;
		}

		// 5. Horizontal rule: ---- (4+ dashes on own line)
		if (/^-{4,}\s*$/.test(lines[i])) {
			blocks.push({ type: 'thematicBreak' });
			i++;
			continue;
		}

		// 6. bq. single-line blockquote
		const bqMatch = lines[i].match(/^bq\.\s+(.*)/);
		if (bqMatch) {
			blocks.push({
				type: 'blockquote',
				children: [{
					type: 'paragraph',
					children: parseInline(bqMatch[1], warnings),
				}],
			});
			i++;
			continue;
		}

		// 7. Paragraph: collect until blank line or another block start
		const paraLines = [];
		while (i < lines.length && !isBlockStart(lines[i]) && lines[i].trim() !== '') {
			paraLines.push(lines[i]);
			i++;
		}
		if (paraLines.length > 0) {
			const text = paraLines.join('\n');
			blocks.push({
				type: 'paragraph',
				children: parseInline(text, warnings),
			});
		} else if (i < lines.length && lines[i].trim() !== '') {
			blocks.push({
				type: 'paragraph',
				children: parseInline(lines[i], warnings),
			});
			i++;
		}
	}

	return blocks;
}

function isBlockStart(line) {
	if (/^h[1-6]\.\s/.test(line)) return true;
	if (/^[*#]+\s/.test(line)) return true;
	if (line.startsWith('|')) return true;
	if (/^-{4,}\s*$/.test(line)) return true;
	if (/^bq\.\s/.test(line)) return true;
	if (/^\{(code|noformat|quote|panel)([:}])/.test(line)) return true;
	return false;
}

function tryMultilineMacro(lines, startIndex, warnings) {
	const line = lines[startIndex];
	const openMatch = line.match(/^\{(code|noformat|quote|panel)(?::([^}]*))?\}/);
	if (!openMatch) return null;

	const macroName = openMatch[1];
	const paramsStr = openMatch[2] || '';
	const closingTag = `{${macroName}}`;

	// Collect content until closing tag
	const contentLines = [];
	let textAfterOpen = line.slice(openMatch[0].length);
	let j = startIndex;

	// Check if closing tag is on the same line after the open tag
	const closeOnSameLine = textAfterOpen.indexOf(closingTag);
	if (closeOnSameLine !== -1) {
		const content = textAfterOpen.slice(0, closeOnSameLine);
		return {
			node: buildMacroNode(macroName, paramsStr, content, warnings),
			nextIndex: startIndex + 1,
		};
	}

	if (textAfterOpen) {
		contentLines.push(textAfterOpen);
	}

	j = startIndex + 1;
	while (j < lines.length) {
		const closeIdx = lines[j].indexOf(closingTag);
		if (closeIdx !== -1) {
			// Everything before the closing tag on this line is content
			if (closeIdx > 0) {
				contentLines.push(lines[j].slice(0, closeIdx));
			}
			const content = contentLines.join('\n');
			return {
				node: buildMacroNode(macroName, paramsStr, content, warnings),
				nextIndex: j + 1,
			};
		}
		contentLines.push(lines[j]);
		j++;
	}

	// Unclosed macro — treat opening line as literal text
	warnings.push(`Unclosed {${macroName}} macro`);
	return null;
}

function buildMacroNode(macroName, paramsStr, content, warnings) {
	if (macroName === 'code') {
		const lang = parseCodeLang(paramsStr);
		return { type: 'code', lang: lang || null, value: content };
	}

	if (macroName === 'noformat') {
		return { type: 'code', lang: null, value: content };
	}

	if (macroName === 'quote') {
		const innerLines = content.split('\n');
		const children = parseBlocks(innerLines, warnings);
		return { type: 'blockquote', children };
	}

	if (macroName === 'panel') {
		const params = parseMacroParams(paramsStr);
		const innerLines = content.split('\n');
		const children = parseBlocks(innerLines, warnings);
		return { type: 'panel', params, children };
	}

	return { type: 'code', lang: null, value: content };
}

function parseCodeLang(paramsStr) {
	if (!paramsStr) return null;
	// Shorthand: {code:javascript}
	if (!paramsStr.includes('=')) {
		return paramsStr;
	}
	// Full form: {code:language=js|title=Example}
	const params = parseMacroParams(paramsStr);
	return params.language || null;
}

function parseMacroParams(paramsStr) {
	if (!paramsStr) return {};
	const params = {};
	const parts = paramsStr.split('|');
	for (const part of parts) {
		const eqIdx = part.indexOf('=');
		if (eqIdx !== -1) {
			params[part.slice(0, eqIdx).trim()] = part.slice(eqIdx + 1).trim();
		}
	}
	return params;
}

// ---------------------------------------------------------------------------
// List Builder
// ---------------------------------------------------------------------------

function buildListTree(listLines, warnings) {
	const items = listLines.map(line => {
		const match = line.match(/^([*#]+)\s(.*)/);
		return { marker: match[1], text: match[2] };
	});

	return buildNestedList(items, 0, 1, warnings);
}

function buildNestedList(items, startIdx, depth, warnings) {
	const markerChar = items[startIdx].marker[depth - 1];
	const ordered = markerChar === '#';
	const children = [];
	let i = startIdx;

	while (i < items.length && items[i].marker.length >= depth) {
		if (items[i].marker.length === depth) {
			const listItemChildren = [
				{
					type: 'paragraph',
					children: parseInline(items[i].text, warnings),
				},
			];
			i++;

			// Collect sub-items
			if (i < items.length && items[i].marker.length > depth) {
				const subList = buildNestedList(items, i, depth + 1, warnings);
				listItemChildren.push(subList);
				// Skip past all sub-items
				while (i < items.length && items[i].marker.length > depth) {
					i++;
				}
			}

			children.push({ type: 'listItem', children: listItemChildren });
		} else {
			// Deeper item without a parent at current depth — attach to last item or create one
			const subList = buildNestedList(items, i, depth + 1, warnings);
			if (children.length > 0) {
				children[children.length - 1].children.push(subList);
			} else {
				children.push({
					type: 'listItem',
					children: [subList],
				});
			}
			while (i < items.length && items[i].marker.length > depth) {
				i++;
			}
		}
	}

	return { type: 'list', ordered, children };
}

// ---------------------------------------------------------------------------
// Table Builder
// ---------------------------------------------------------------------------

function buildTable(tableLines, warnings) {
	const rows = [];

	for (const line of tableLines) {
		const row = parseTableRow(line, warnings);
		rows.push(row);
	}

	return { type: 'table', children: rows };
}

function parseTableRow(line, warnings) {
	const isHeader = line.startsWith('||');
	const cells = [];

	if (isHeader) {
		// Split on ||, trim leading and trailing empty entries
		const parts = splitTableCells(line, '||');
		for (const cellText of parts) {
			cells.push({
				type: 'tableCell',
				isHeader: true,
				children: parseInline(cellText.trim(), warnings),
			});
		}
	} else {
		const parts = splitTableCells(line, '|');
		for (const cellText of parts) {
			cells.push({
				type: 'tableCell',
				isHeader: false,
				children: parseInline(cellText.trim(), warnings),
			});
		}
	}

	return { type: 'tableRow', isHeader, children: cells };
}

function splitTableCells(line, delimiter) {
	const delimLen = delimiter.length;
	const cells = [];
	let current = '';
	let i = 0;

	// Skip leading delimiter
	if (line.startsWith(delimiter)) {
		i = delimLen;
	}

	while (i < line.length) {
		if (line[i] === '\\' && i + 1 < line.length && line[i + 1] === delimiter[0]) {
			current += line[i + 1];
			i += 2;
		} else if (line.slice(i, i + delimLen) === delimiter) {
			cells.push(current);
			current = '';
			i += delimLen;
		} else {
			current += line[i];
			i++;
		}
	}

	// If there's trailing content after the last delimiter, include it
	// But typically table lines end with the delimiter, so current should be empty
	if (current.trim() !== '') {
		cells.push(current);
	}

	return cells;
}

// ---------------------------------------------------------------------------
// Phase 2: Inline Parser
// ---------------------------------------------------------------------------

function parseInline(text, warnings) {
	if (!text) return [{ type: 'text', value: '' }];

	const nodes = [];
	let pos = 0;
	let buf = '';

	function flushBuf() {
		if (buf) {
			nodes.push({ type: 'text', value: buf });
			buf = '';
		}
	}

	while (pos < text.length) {
		// Backslash escapes
		if (text[pos] === '\\' && pos + 1 < text.length) {
			// Double backslash = line break
			if (text[pos + 1] === '\\') {
				flushBuf();
				nodes.push({ type: 'break' });
				pos += 2;
				continue;
			}
			// Single backslash + special char = literal
			const nextCh = text[pos + 1];
			if ('*_-+^~{}[]!|\\'.includes(nextCh)) {
				buf += nextCh;
				pos += 2;
				continue;
			}
		}

		// Inline code: {{...}}
		if (text[pos] === '{' && text[pos + 1] === '{') {
			const closeIdx = text.indexOf('}}', pos + 2);
			if (closeIdx !== -1) {
				flushBuf();
				nodes.push({ type: 'inlineCode', value: text.slice(pos + 2, closeIdx) });
				pos = closeIdx + 2;
				continue;
			}
		}

		// Color macro: {color:X}...{color}
		if (text[pos] === '{') {
			const colorMatch = text.slice(pos).match(/^\{color:([^}]+)\}/);
			if (colorMatch) {
				const colorVal = colorMatch[1];
				const afterOpen = pos + colorMatch[0].length;
				const closeIdx = text.indexOf('{color}', afterOpen);
				if (closeIdx !== -1) {
					flushBuf();
					const innerText = text.slice(afterOpen, closeIdx);
					nodes.push({
						type: 'color',
						color: colorVal,
						children: parseInline(innerText, warnings),
					});
					pos = closeIdx + '{color}'.length;
					continue;
				}
			}

			// Unknown macro detection: {someName...}
			const unknownMacroMatch = text.slice(pos).match(/^\{([a-zA-Z][a-zA-Z0-9]*)(?::([^}]*))?\}/);
			if (unknownMacroMatch) {
				const mName = unknownMacroMatch[1];
				if (!MULTILINE_MACROS.has(mName) && mName !== 'color') {
					flushBuf();
					warnings.push(`Unknown macro: {${mName}}`);
					buf += unknownMacroMatch[0];
					pos += unknownMacroMatch[0].length;
					continue;
				}
			}
		}

		// Links: [...|...] or [...] or [~username]
		if (text[pos] === '[') {
			const closeIdx = findClosingBracket(text, pos);
			if (closeIdx !== -1) {
				const inner = text.slice(pos + 1, closeIdx);

				// Mention: [~username]
				if (inner.startsWith('~')) {
					flushBuf();
					nodes.push({ type: 'mention', value: inner.slice(1) });
					pos = closeIdx + 1;
					continue;
				}

				// Link with text: [text|url]
				const pipeIdx = inner.indexOf('|');
				if (pipeIdx !== -1) {
					flushBuf();
					const linkText = inner.slice(0, pipeIdx);
					const url = inner.slice(pipeIdx + 1);
					nodes.push({
						type: 'link',
						url,
						children: [{ type: 'text', value: linkText }],
					});
					pos = closeIdx + 1;
					continue;
				}

				// Bare URL link: [url]
				flushBuf();
				nodes.push({
					type: 'link',
					url: inner,
					children: [{ type: 'text', value: inner }],
				});
				pos = closeIdx + 1;
				continue;
			}
		}

		// Images: !url! (but not !...! that might be something else)
		if (text[pos] === '!') {
			const closeIdx = text.indexOf('!', pos + 1);
			if (closeIdx !== -1 && closeIdx > pos + 1) {
				const imgContent = text.slice(pos + 1, closeIdx);
				// Only treat as image if it doesn't contain spaces (basic heuristic)
				if (!imgContent.includes(' ') || imgContent.includes('/') || imgContent.includes('.')) {
					flushBuf();
					nodes.push({ type: 'image', url: imgContent });
					pos = closeIdx + 1;
					continue;
				}
			}
		}

		// Inline formatting delimiters: * _ - + ^ ~
		const delimResult = tryInlineDelimiter(text, pos, warnings);
		if (delimResult) {
			flushBuf();
			nodes.push(delimResult.node);
			pos = delimResult.nextPos;
			continue;
		}

		buf += text[pos];
		pos++;
	}

	flushBuf();

	return nodes.length > 0 ? nodes : [{ type: 'text', value: '' }];
}

function findClosingBracket(text, openPos) {
	for (let i = openPos + 1; i < text.length; i++) {
		if (text[i] === ']') return i;
		if (text[i] === '\n') return -1;
	}
	return -1;
}

const DELIMITER_MAP = {
	'*': 'strong',
	'_': 'emphasis',
	'-': 'delete',
	'+': 'underline',
	'^': 'superscript',
	'~': 'subscript',
};

function tryInlineDelimiter(text, pos, warnings) {
	const ch = text[pos];
	if (!DELIMITER_MAP[ch]) return null;

	const nodeType = DELIMITER_MAP[ch];

	// Opening delimiter: must not be preceded by alphanumeric (unless at start),
	// and must not be followed by whitespace
	if (pos + 1 >= text.length) return null;
	if (text[pos + 1] === ' ' || text[pos + 1] === '\t' || text[pos + 1] === ch) return null;

	// Find the closing delimiter
	const closeIdx = findClosingDelimiter(text, pos + 1, ch);
	if (closeIdx === -1) {
		// Unmatched delimiter — preserve as literal
		warnings.push(`Unmatched delimiter: ${ch}`);
		return null;
	}

	// Closing delimiter must not be preceded by whitespace
	if (text[closeIdx - 1] === ' ' || text[closeIdx - 1] === '\t') {
		warnings.push(`Unmatched delimiter: ${ch}`);
		return null;
	}

	const innerText = text.slice(pos + 1, closeIdx);
	const children = parseInline(innerText, warnings);

	return {
		node: { type: nodeType, children },
		nextPos: closeIdx + 1,
	};
}

function findClosingDelimiter(text, startPos, delimChar) {
	for (let i = startPos; i < text.length; i++) {
		if (text[i] === '\\' && i + 1 < text.length) {
			i++; // skip escaped char
			continue;
		}
		// Don't match inside {{...}}
		if (text[i] === '{' && text[i + 1] === '{') {
			const closeCode = text.indexOf('}}', i + 2);
			if (closeCode !== -1) {
				i = closeCode + 1;
				continue;
			}
		}
		// Don't match inside [...]
		if (text[i] === '[') {
			const closeBracket = findClosingBracket(text, i);
			if (closeBracket !== -1) {
				i = closeBracket;
				continue;
			}
		}
		if (text[i] === delimChar) {
			return i;
		}
	}
	return -1;
}
