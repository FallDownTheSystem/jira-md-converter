import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mdToJira } from '../src/converters/md-to-jira.js';

describe('mdToJira', () => {
	it('should return object with output and warnings', () => {
		const result = mdToJira('hello');
		assert.ok(typeof result.output === 'string');
		assert.ok(Array.isArray(result.warnings));
	});

	describe('headings', () => {
		it('should convert h1 through h6', () => {
			const result = mdToJira('# H1\n## H2\n### H3\n#### H4\n##### H5\n###### H6');
			assert.ok(result.output.includes('h1. H1'));
			assert.ok(result.output.includes('h2. H2'));
			assert.ok(result.output.includes('h3. H3'));
			assert.ok(result.output.includes('h4. H4'));
			assert.ok(result.output.includes('h5. H5'));
			assert.ok(result.output.includes('h6. H6'));
		});
	});

	describe('inline formatting', () => {
		it('should convert bold', () => {
			const result = mdToJira('**bold**');
			assert.ok(result.output.includes('*bold*'));
		});

		it('should convert italic', () => {
			const result = mdToJira('*italic*');
			assert.ok(result.output.includes('_italic_'));
		});

		it('should convert strikethrough', () => {
			const result = mdToJira('~~strike~~');
			assert.ok(result.output.includes('-strike-'));
		});

		it('should convert inline code', () => {
			const result = mdToJira('`code`');
			assert.ok(result.output.includes('{{code}}'));
		});
	});

	describe('code blocks', () => {
		it('should convert code block with language', () => {
			const result = mdToJira('```js\nconsole.log(1)\n```');
			assert.ok(result.output.includes('{code:js}'));
			assert.ok(result.output.includes('console.log(1)'));
			assert.ok(result.output.includes('{code}'));
		});

		it('should convert code block without language', () => {
			const result = mdToJira('```\nhello\n```');
			assert.ok(result.output.includes('{code}\nhello\n{code}'));
		});
	});

	describe('links', () => {
		it('should convert link with text', () => {
			const result = mdToJira('[click here](http://example.com)');
			assert.ok(result.output.includes('[click here|http://example.com]'));
		});

		it('should convert bare URL link (text matches URL)', () => {
			const result = mdToJira('[http://example.com](http://example.com)');
			assert.ok(result.output.includes('[http://example.com]'));
		});

		it('should handle autolink URLs', () => {
			const result = mdToJira('http://example.com');
			assert.ok(result.output.includes('http://example.com'));
		});
	});

	describe('images', () => {
		it('should convert image dropping alt text', () => {
			const result = mdToJira('![alt text](http://img.png)');
			assert.ok(result.output.includes('!http://img.png!'));
		});
	});

	describe('lists', () => {
		it('should convert unordered list', () => {
			const result = mdToJira('- item a\n- item b');
			assert.ok(result.output.includes('* item a'));
			assert.ok(result.output.includes('* item b'));
		});

		it('should convert ordered list', () => {
			const result = mdToJira('1. first\n2. second');
			assert.ok(result.output.includes('# first'));
			assert.ok(result.output.includes('# second'));
		});

		it('should convert nested unordered list', () => {
			const result = mdToJira('- a\n  - b\n    - c');
			assert.ok(result.output.includes('* a'));
			assert.ok(result.output.includes('** b'));
			assert.ok(result.output.includes('*** c'));
		});

		it('should convert mixed nested lists (3 levels)', () => {
			const result = mdToJira('1. foo\n   - bar\n     1. baz');
			assert.ok(result.output.includes('# foo'));
			assert.ok(result.output.includes('#* bar'));
			assert.ok(result.output.includes('#*# baz'));
		});
	});

	describe('tables', () => {
		it('should convert table with header and data rows', () => {
			const result = mdToJira('| H1 | H2 |\n|---|---|\n| a | b |');
			assert.ok(result.output.includes('||H1||H2||'));
			assert.ok(result.output.includes('|a|b|'));
		});

		it('should handle formatting inside table cells', () => {
			const result = mdToJira('| **bold** | `code` |\n|---|---|\n| _it_ | x |');
			assert.ok(result.output.includes('*bold*'));
			assert.ok(result.output.includes('{{code}}'));
		});
	});

	describe('blockquotes', () => {
		it('should convert single blockquote', () => {
			const result = mdToJira('> hello world');
			assert.ok(result.output.includes('{quote}'));
			assert.ok(result.output.includes('hello world'));
			assert.ok(result.output.includes('{quote}'));
		});

		it('should convert multi-paragraph blockquote', () => {
			const result = mdToJira('> para one\n>\n> para two');
			assert.ok(result.output.includes('{quote}'));
			assert.ok(result.output.includes('para one'));
			assert.ok(result.output.includes('para two'));
		});
	});

	describe('horizontal rule', () => {
		it('should convert thematic break', () => {
			const result = mdToJira('---');
			assert.ok(result.output.includes('----'));
		});
	});

	describe('hard line break', () => {
		it('should convert hard break to Jira line break', () => {
			const result = mdToJira('line one  \nline two');
			assert.ok(result.output.includes('\\\\'));
		});
	});

	describe('edge cases', () => {
		it('should handle bold inside list item', () => {
			const result = mdToJira('* *Hello* test');
			assert.ok(result.output.includes('_Hello_'));
			assert.ok(result.output.includes('test'));
		});

		it('should handle unknown node types gracefully', async () => {
			const result = mdToJira('<custom-element>text</custom-element>');
			assert.ok(result.warnings.length > 0);
		});

		it('should produce warning for raw HTML', () => {
			const result = mdToJira('<div>hello</div>');
			assert.ok(result.warnings.some(w => w.includes('Raw HTML')));
		});
	});
});
