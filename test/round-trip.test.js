import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mdToJira } from '../src/converters/md-to-jira.js';
import { jiraToMd } from '../src/converters/jira-to-md.js';

/**
 * Round-trip helper: MD -> Jira -> MD
 * Returns the final MD output and both intermediate results.
 */
function roundTrip(md) {
	const toJira = mdToJira(md);
	const backToMd = jiraToMd(toJira.output);
	return {
		jira: toJira.output,
		md: backToMd.output,
		jiraWarnings: toJira.warnings,
		mdWarnings: backToMd.warnings,
	};
}

describe('round-trip: MD -> Jira -> MD', () => {
	describe('simple elements', () => {
		it('should round-trip headings', () => {
			const result = roundTrip('# Hello');
			assert.ok(result.md.includes('# Hello'), `expected "# Hello" in: ${result.md}`);
		});

		it('should round-trip h1 through h6', () => {
			for (let i = 1; i <= 6; i++) {
				const prefix = '#'.repeat(i);
				const result = roundTrip(`${prefix} Heading ${i}`);
				assert.ok(
					result.md.includes(`${prefix} Heading ${i}`),
					`expected "${prefix} Heading ${i}" in: ${result.md}`
				);
			}
		});

		it('should round-trip bold', () => {
			const result = roundTrip('**bold**');
			assert.ok(result.md.includes('**bold**'), `expected "**bold**" in: ${result.md}`);
		});

		it('should round-trip italic', () => {
			const result = roundTrip('*italic*');
			assert.ok(
				result.md.includes('*italic*'),
				`expected "*italic*" in: ${result.md}`
			);
		});

		it('should round-trip inline code', () => {
			const result = roundTrip('`code`');
			assert.ok(result.md.includes('`code`'), `expected "\`code\`" in: ${result.md}`);
		});

		it('should round-trip strikethrough', () => {
			const result = roundTrip('~~strike~~');
			assert.ok(result.md.includes('~~strike~~'), `expected "~~strike~~" in: ${result.md}`);
		});
	});

	describe('mixed document', () => {
		it('should preserve all semantic elements in a mixed document', () => {
			const input = [
				'# Title',
				'',
				'Some **bold** and *italic* text.',
				'',
				'- List item 1',
				'- List item 2',
			].join('\n');

			const result = roundTrip(input);

			assert.ok(result.md.includes('# Title'), 'heading preserved');
			assert.ok(result.md.includes('**bold**'), 'bold preserved');
			assert.ok(result.md.includes('*italic*'), 'italic preserved');
			assert.ok(result.md.includes('List item 1'), 'list item 1 preserved');
			assert.ok(result.md.includes('List item 2'), 'list item 2 preserved');
		});
	});

	describe('complex nested lists', () => {
		it('should preserve nesting structure for unordered lists', () => {
			const input = [
				'- Item 1',
				'  - Nested A',
				'    - Deep nested',
				'- Item 2',
			].join('\n');

			const result = roundTrip(input);

			assert.ok(result.md.includes('Item 1'), 'top-level item preserved');
			assert.ok(result.md.includes('Nested A'), 'nested item preserved');
			assert.ok(result.md.includes('Deep nested'), 'deep nested item preserved');
			assert.ok(result.md.includes('Item 2'), 'second top-level item preserved');

			// Verify nesting structure: Deep nested should be indented more than Nested A
			const lines = result.md.split('\n').filter(l => l.trim() !== '');
			const nestedALine = lines.find(l => l.includes('Nested A'));
			const deepLine = lines.find(l => l.includes('Deep nested'));
			assert.ok(nestedALine, 'Nested A line exists');
			assert.ok(deepLine, 'Deep nested line exists');

			const nestedAIndent = nestedALine.length - nestedALine.trimStart().length;
			const deepIndent = deepLine.length - deepLine.trimStart().length;
			assert.ok(deepIndent > nestedAIndent, 'deep nested should be more indented than nested');
		});
	});

	describe('ordered lists', () => {
		it('should round-trip ordered lists', () => {
			const input = [
				'1. First',
				'2. Second',
				'3. Third',
			].join('\n');

			const result = roundTrip(input);

			assert.ok(result.md.includes('First'), 'first item preserved');
			assert.ok(result.md.includes('Second'), 'second item preserved');
			assert.ok(result.md.includes('Third'), 'third item preserved');

			// Verify they are still ordered list markers
			const lines = result.md.split('\n').filter(l => l.trim() !== '');
			const listLines = lines.filter(l => /^\d+\.\s/.test(l.trim()));
			assert.ok(listLines.length >= 3, `expected at least 3 ordered list lines, got ${listLines.length}`);
		});
	});

	describe('table with formatting', () => {
		it('should preserve table structure and inline formatting', () => {
			const input = [
				'| Header 1 | Header 2 |',
				'|---|---|',
				'| **bold** | `code` |',
				'| normal | text |',
			].join('\n');

			const result = roundTrip(input);

			assert.ok(result.md.includes('Header 1'), 'header 1 preserved');
			assert.ok(result.md.includes('Header 2'), 'header 2 preserved');
			assert.ok(result.md.includes('**bold**'), 'bold inside cell preserved');
			assert.ok(result.md.includes('`code`'), 'inline code inside cell preserved');
			assert.ok(result.md.includes('normal'), 'data cell preserved');

			// Verify table structure: pipe characters and separator row
			assert.ok(result.md.includes('|'), 'table uses pipe delimiters');
			assert.match(result.md, /\|[\s-]+\|/, 'table has separator row');
		});
	});

	describe('code block', () => {
		it('should preserve code content and language', () => {
			const input = '```js\nconst x = 1;\n```';

			const result = roundTrip(input);

			assert.ok(result.md.includes('```js'), 'language tag preserved');
			assert.ok(result.md.includes('const x = 1;'), 'code content preserved');
			// Verify closing fence
			const lines = result.md.split('\n');
			const closingFence = lines.filter(l => l.trim() === '```');
			assert.ok(closingFence.length >= 1, 'closing code fence present');
		});

		it('should preserve code block without language', () => {
			const input = '```\nhello world\n```';

			const result = roundTrip(input);

			assert.ok(result.md.includes('hello world'), 'code content preserved');
			assert.ok(result.md.includes('```'), 'code fences present');
		});
	});

	describe('blockquote', () => {
		it('should round-trip a blockquote', () => {
			const result = roundTrip('> This is a quote');

			assert.ok(result.md.includes('>'), 'blockquote marker preserved');
			assert.ok(result.md.includes('This is a quote'), 'quote content preserved');
		});
	});

	describe('link', () => {
		it('should round-trip a link with text', () => {
			const result = roundTrip('[click here](http://example.com)');

			assert.ok(result.md.includes('click here'), 'link text preserved');
			assert.ok(result.md.includes('http://example.com'), 'link URL preserved');
			assert.match(
				result.md,
				/\[click here\]\(http:\/\/example\.com\)/,
				'link has correct markdown format'
			);
		});
	});

	describe('image', () => {
		it('should round-trip an image (empty alt text)', () => {
			const result = roundTrip('![](http://img.png)');

			assert.ok(result.md.includes('http://img.png'), 'image URL preserved');
			assert.match(result.md, /!\[.*\]\(http:\/\/img\.png\)/, 'image has markdown format');
		});
	});

	describe('horizontal rule', () => {
		it('should round-trip a horizontal rule', () => {
			const result = roundTrip('---');

			assert.match(result.md, /---/, 'horizontal rule preserved');
		});
	});

	describe('no-warnings round-trip', () => {
		it('should produce no warnings for headings', () => {
			const result = roundTrip('# Simple heading');
			assert.deepStrictEqual(result.jiraWarnings, [], 'no MD->Jira warnings');
			assert.deepStrictEqual(result.mdWarnings, [], 'no Jira->MD warnings');
		});

		it('should produce no warnings for bold text', () => {
			const result = roundTrip('**bold**');
			assert.deepStrictEqual(result.jiraWarnings, [], 'no MD->Jira warnings');
			assert.deepStrictEqual(result.mdWarnings, [], 'no Jira->MD warnings');
		});

		it('should produce no warnings for inline code', () => {
			const result = roundTrip('`code`');
			assert.deepStrictEqual(result.jiraWarnings, [], 'no MD->Jira warnings');
			assert.deepStrictEqual(result.mdWarnings, [], 'no Jira->MD warnings');
		});

		it('should produce no warnings for code blocks', () => {
			const result = roundTrip('```js\nconst x = 1;\n```');
			assert.deepStrictEqual(result.jiraWarnings, [], 'no MD->Jira warnings');
			assert.deepStrictEqual(result.mdWarnings, [], 'no Jira->MD warnings');
		});

		it('should produce no warnings for links', () => {
			const result = roundTrip('[click](http://example.com)');
			assert.deepStrictEqual(result.jiraWarnings, [], 'no MD->Jira warnings');
			assert.deepStrictEqual(result.mdWarnings, [], 'no Jira->MD warnings');
		});

		it('should produce no warnings for ordered lists', () => {
			const result = roundTrip('1. First\n2. Second');
			assert.deepStrictEqual(result.jiraWarnings, [], 'no MD->Jira warnings');
			assert.deepStrictEqual(result.mdWarnings, [], 'no Jira->MD warnings');
		});
	});

	describe('Jira -> MD -> Jira round-trip', () => {
		/**
		 * Reverse round-trip helper: Jira -> MD -> Jira
		 */
		function reverseRoundTrip(jira) {
			const toMd = jiraToMd(jira);
			const backToJira = mdToJira(toMd.output);
			return {
				md: toMd.output,
				jira: backToJira.output,
				mdWarnings: toMd.warnings,
				jiraWarnings: backToJira.warnings,
			};
		}

		it('should round-trip Jira heading', () => {
			const result = reverseRoundTrip('h1. Hello');
			assert.ok(result.jira.includes('h1. Hello'), `expected "h1. Hello" in: ${result.jira}`);
		});

		it('should round-trip Jira bold', () => {
			const result = reverseRoundTrip('*bold*');
			assert.ok(result.jira.includes('*bold*'), `expected "*bold*" in: ${result.jira}`);
		});

		it('should round-trip Jira inline code', () => {
			const result = reverseRoundTrip('{{code}}');
			assert.ok(result.jira.includes('{{code}}'), `expected "{{code}}" in: ${result.jira}`);
		});

		it('should round-trip Jira code block', () => {
			const result = reverseRoundTrip('{code:js}\nconst x = 1;\n{code}');
			assert.ok(result.jira.includes('{code:js}'), 'code language preserved');
			assert.ok(result.jira.includes('const x = 1;'), 'code content preserved');
			assert.ok(result.jira.includes('{code}'), 'code closing tag preserved');
		});

		it('should round-trip Jira link', () => {
			const result = reverseRoundTrip('[click here|http://example.com]');
			assert.ok(result.jira.includes('click here'), 'link text preserved');
			assert.ok(result.jira.includes('http://example.com'), 'link URL preserved');
		});

		it('should round-trip Jira unordered list', () => {
			const result = reverseRoundTrip('* item 1\n* item 2');
			assert.ok(result.jira.includes('* item 1'), 'first item preserved');
			assert.ok(result.jira.includes('* item 2'), 'second item preserved');
		});
	});
});
