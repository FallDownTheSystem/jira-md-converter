import { parseJira } from '../parsers/jira-parser.js';

export function jiraToMd(input) {
	const warnings = [];
	try {
		const normalized = input.replace(/\r\n?/g, '\n');
		const { root, warnings: parseWarnings } = parseJira(normalized);
		warnings.push(...parseWarnings);
		const ctx = {
			listDepth: 0,
			listTypeStack: [],
			inTableCell: false,
			warnings,
		};
		const output = convertNode(root, ctx);
		return { output, warnings };
	} catch (err) {
		warnings.push(`Converter error: ${err.message}`);
		return { output: '', warnings };
	}
}

function escapeMdText(text, ctx) {
	let result = '';
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		const prev = i > 0 ? text[i - 1] : undefined;
		const next = i < text.length - 1 ? text[i + 1] : undefined;
		const atLineStart = prev === undefined || prev === '\n';

		if (ch === '\\') {
			result += '\\\\';
			continue;
		}

		if (ch === '`') {
			result += '\\`';
			continue;
		}

		if (atLineStart) {
			if (ch === '#') {
				result += '\\#';
				continue;
			}
			if (ch === '>') {
				result += '\\>';
				continue;
			}
			if ((ch === '-' || ch === '+' || ch === '*') && next === ' ') {
				result += '\\' + ch;
				continue;
			}
			if (/\d/.test(ch)) {
				let j = i + 1;
				while (j < text.length && /\d/.test(text[j])) j++;
				if (j < text.length && text[j] === '.') {
					result += text.slice(i, j) + '\\.';
					i = j;
					continue;
				}
			}
		}

		if (ch === '*' || ch === '_' || ch === '~') {
			const prevIsSpace = prev === undefined || /\s/.test(prev);
			const nextIsSpace = next === undefined || /\s/.test(next);
			if (!(prevIsSpace && nextIsSpace)) {
				result += '\\' + ch;
				continue;
			}
		}

		if (ch === '[' && next !== undefined && next !== ' ') {
			result += '\\[';
			continue;
		}

		if (ch === ']' && next === '(') {
			result += '\\]';
			continue;
		}

		if (ch === '!' && next !== undefined && next !== ' ') {
			result += '\\!';
			continue;
		}

		if (ctx.inTableCell && ch === '|') {
			result += '\\|';
			continue;
		}

		result += ch;
	}
	return result;
}

function getListIndent(typeStack) {
	let indent = 0;
	for (let i = 0; i < typeStack.length - 1; i++) {
		indent += typeStack[i] === 'ordered' ? 3 : 2;
	}
	return ' '.repeat(indent);
}

function convertChildren(node, ctx) {
	if (!node.children) return '';
	return node.children.map(child => convertNode(child, ctx)).join('');
}

function convertNode(node, ctx) {
	try {
		switch (node.type) {
			case 'root': {
				const parts = node.children.map(child => convertNode(child, ctx));
				return parts.join('\n').replace(/\n+$/, '\n');
			}

			case 'heading': {
				const prefix = '#'.repeat(node.depth || 1);
				const content = convertChildren(node, ctx);
				return `${prefix} ${content}\n`;
			}

			case 'paragraph': {
				const content = convertChildren(node, ctx);
				if (ctx.listDepth > 0) {
					return content;
				}
				return content + '\n';
			}

			case 'text':
				return escapeMdText(node.value || '', ctx);

			case 'strong':
				return `**${convertChildren(node, ctx)}**`;

			case 'emphasis':
				return `*${convertChildren(node, ctx)}*`;

			case 'delete':
				return `~~${convertChildren(node, ctx)}~~`;

			case 'underline':
				return `<u>${convertChildren(node, ctx)}</u>`;

			case 'superscript':
				return `<sup>${convertChildren(node, ctx)}</sup>`;

			case 'subscript':
				return `<sub>${convertChildren(node, ctx)}</sub>`;

			case 'inlineCode':
				return `\`${node.value || ''}\``;

			case 'code': {
				const lang = node.lang || '';
				return `\`\`\`${lang}\n${node.value || ''}\n\`\`\`\n`;
			}

			case 'link': {
				const text = convertChildren(node, ctx);
				const url = node.url || '';
				return `[${text}](${url})`;
			}

			case 'image':
				return `![](${node.url || ''})`;

			case 'list': {
				const type = node.ordered ? 'ordered' : 'unordered';
				ctx.listTypeStack.push(type);
				ctx.listDepth++;
				const items = node.children.map(child => convertNode(child, ctx)).join('\n');
				ctx.listTypeStack.pop();
				ctx.listDepth--;
				if (ctx.listDepth === 0) {
					return items + '\n';
				}
				return items;
			}

			case 'listItem': {
				const indent = getListIndent(ctx.listTypeStack);
				const type = ctx.listTypeStack[ctx.listTypeStack.length - 1];
				const marker = type === 'ordered' ? '1.' : '-';
				const parts = [];
				for (const child of node.children || []) {
					parts.push(convertNode(child, ctx));
				}
				const firstContent = parts[0] || '';
				let result = `${indent}${marker} ${firstContent}`;
				for (let i = 1; i < parts.length; i++) {
					result += '\n' + parts[i];
				}
				return result;
			}

			case 'table': {
				const rows = [];
				for (let i = 0; i < (node.children || []).length; i++) {
					const row = node.children[i];
					const cellCtx = { ...ctx, inTableCell: true };
					const cells = (row.children || []).map(cell => {
						const content = convertChildren(cell, cellCtx);
						return content || ' ';
					});
					rows.push('| ' + cells.join(' | ') + ' |');
					if (i === 0) {
						rows.push('| ' + cells.map(() => '---').join(' | ') + ' |');
					}
				}
				return rows.join('\n') + '\n';
			}

			case 'tableRow':
			case 'tableCell':
				return convertChildren(node, ctx);

			case 'blockquote': {
				const parts = (node.children || []).map(child => convertNode(child, ctx));
				const content = parts.join('\n').replace(/\n+$/, '');
				const lines = content.split('\n');
				return lines.map(line => line ? '> ' + line : '>').join('\n') + '\n';
			}

			case 'panel': {
				const title = node.params?.title;
				const parts = (node.children || []).map(child => convertNode(child, ctx));
				const content = parts.join('\n').replace(/\n+$/, '');
				const lines = [];
				if (title) {
					const escapedTitle = escapeMdText(title, ctx);
					lines.push(`> **${escapedTitle}**`);
				}
				for (const line of content.split('\n')) {
					lines.push(line ? '> ' + line : '>');
				}
				return lines.join('\n') + '\n';
			}

			case 'thematicBreak':
				return '---\n';

			case 'break':
				return '  \n';

			case 'mention':
				return `@${node.value || ''}`;

			case 'color':
				return convertChildren(node, ctx);

			default: {
				ctx.warnings.push(`Unknown node type: ${node.type}`);
				if (node.children) {
					return convertChildren(node, ctx);
				}
				if (node.value) {
					return escapeMdText(node.value, ctx);
				}
				return '';
			}
		}
	} catch (err) {
		ctx.warnings.push(`Error converting ${node.type}: ${err.message}`);
		return '';
	}
}
