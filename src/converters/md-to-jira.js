import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';

const parser = unified().use(remarkParse).use(remarkGfm);

export function parseMd(input) {
	const normalized = input.replace(/\r\n?/g, '\n');
	return parser.parse(normalized);
}

function escapeJiraText(text, ctx) {
	let result = '';
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		const prev = i > 0 ? text[i - 1] : undefined;
		const next = i < text.length - 1 ? text[i + 1] : undefined;

		if (ch === '{' || ch === '}') {
			result += '\\' + ch;
			continue;
		}

		if (ch === '[' && (next !== undefined && (next !== ' ' || next === '|'))) {
			result += '\\' + ch;
			continue;
		}

		if (ch === ']' && prev === '[') {
			result += '\\' + ch;
			continue;
		}

		if (ch === '!' && next !== undefined && next !== ' ') {
			result += '\\' + ch;
			continue;
		}

		if ('*_-+^~'.includes(ch)) {
			const atWordStart = prev === undefined || prev === ' ' || prev === '\n';
			const atWordEnd = next === undefined || next === ' ' || next === '\n';
			if (atWordStart || atWordEnd) {
				result += '\\' + ch;
				continue;
			}
		}

		if (ctx.inTableCell && ch === '|') {
			result += '\\' + ch;
			continue;
		}

		result += ch;
	}
	return result;
}

function stripHtmlTags(html) {
	return html.replace(/<[^>]*>/g, '');
}

function convertNode(node, ctx) {
	switch (node.type) {
		case 'root':
			return convertChildren(node, ctx, '\n');

		case 'heading': {
			const content = convertInlineChildren(node, ctx);
			return `h${node.depth}. ${content}\n`;
		}

		case 'paragraph': {
			const content = convertInlineChildren(node, ctx);
			if (ctx.listDepth > 0) {
				return content;
			}
			return content + '\n';
		}

		case 'text':
			return escapeJiraText(node.value, ctx);

		case 'strong': {
			const content = convertInlineChildren(node, ctx);
			return `*${content}*`;
		}

		case 'emphasis': {
			const content = convertInlineChildren(node, ctx);
			return `_${content}_`;
		}

		case 'delete': {
			const content = convertInlineChildren(node, ctx);
			return `-${content}-`;
		}

		case 'inlineCode':
			return `{{${node.value}}}`;

		case 'code': {
			const lang = node.lang ? `:${node.lang}` : '';
			return `{code${lang}}\n${node.value}\n{code}\n`;
		}

		case 'link': {
			const text = convertInlineChildren(node, ctx);
			const url = node.url;
			if (!text || text === url) {
				return `[${url}]`;
			}
			return `[${text}|${url}]`;
		}

		case 'image':
			return `!${node.url}!`;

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
			const marker = ctx.listTypeStack
				.map(t => (t === 'ordered' ? '#' : '*'))
				.join('');
			const parts = node.children.map(child => convertNode(child, ctx));
			const content = parts.join('\n');
			return `${marker} ${content}`;
		}

		case 'table': {
			const rows = node.children.map((row, rowIndex) => {
				const cells = row.children.map(cell => {
					const cellCtx = { ...ctx, inTableCell: true };
					const content = convertInlineChildren(cell, cellCtx);
					return content;
				});
				if (rowIndex === 0) {
					return '||' + cells.join('||') + '||';
				}
				return '|' + cells.join('|') + '|';
			});
			return rows.join('\n') + '\n';
		}

		case 'tableRow':
		case 'tableCell':
			return convertInlineChildren(node, ctx);

		case 'blockquote': {
			const content = convertBlockquoteChildren(node, ctx);
			return `{quote}\n${content}\n{quote}\n`;
		}

		case 'thematicBreak':
			return '----\n';

		case 'break':
			return '\\\\';

		case 'html': {
			const text = stripHtmlTags(node.value);
			ctx.warnings.push(`Raw HTML stripped: ${node.value}`);
			return text;
		}

		default: {
			ctx.warnings.push(`Unknown node type: ${node.type}`);
			if (node.children) {
				return convertInlineChildren(node, ctx);
			}
			if (node.value) {
				return node.value;
			}
			return '';
		}
	}
}

function convertInlineChildren(node, ctx) {
	if (!node.children) return '';
	return node.children.map(child => convertNode(child, ctx)).join('');
}

function convertBlockquoteChildren(node, ctx) {
	const parts = [];
	for (const child of node.children) {
		if (child.type === 'blockquote') {
			parts.push(convertBlockquoteChildren(child, ctx));
		} else {
			parts.push(convertNode(child, ctx));
		}
	}
	return parts.join('\n').replace(/\n+$/, '');
}

function convertChildren(node, ctx, separator) {
	const parts = [];
	for (let i = 0; i < node.children.length; i++) {
		const child = node.children[i];
		const result = convertNode(child, ctx);
		parts.push(result);
	}
	return parts.join(separator).replace(/\n{3,}/g, '\n\n').replace(/\n+$/, '\n');
}

export function mdToJira(input) {
	const warnings = [];
	const tree = parseMd(input);
	const ctx = {
		listDepth: 0,
		listTypeStack: [],
		inTableCell: false,
		warnings,
	};
	const output = convertNode(tree, ctx);
	return { output, warnings };
}
