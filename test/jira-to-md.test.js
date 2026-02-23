import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { jiraToMd } from '../src/converters/jira-to-md.js';

describe('jiraToMd', () => {
	// 1. Return shape verification
	describe('return shape', () => {
		it('should return object with output and warnings', () => {
			const result = jiraToMd('hello');
			assert.ok(typeof result.output === 'string');
			assert.ok(Array.isArray(result.warnings));
		});

		it('should return output as a string', () => {
			const result = jiraToMd('some text');
			assert.strictEqual(typeof result.output, 'string');
		});

		it('should return warnings as an array', () => {
			const result = jiraToMd('some text');
			assert.ok(Array.isArray(result.warnings));
		});
	});

	// 2. Headings
	describe('headings', () => {
		it('should convert h1 through h6', () => {
			for (let i = 1; i <= 6; i++) {
				const result = jiraToMd(`h${i}. Heading ${i}`);
				const prefix = '#'.repeat(i);
				assert.ok(result.output.includes(`${prefix} Heading ${i}`),
					`h${i} should produce ${'#'.repeat(i)} prefix`);
			}
		});

		it('should convert h1. Hello to # Hello', () => {
			const result = jiraToMd('h1. Hello');
			assert.match(result.output, /^# Hello\n$/);
		});

		it('should convert h3. Deep to ### Deep', () => {
			const result = jiraToMd('h3. Deep');
			assert.match(result.output, /^### Deep\n$/);
		});
	});

	// 3. Inline formatting
	describe('inline formatting', () => {
		it('should convert bold *text* to **text**', () => {
			const result = jiraToMd('*bold*');
			assert.ok(result.output.includes('**bold**'));
		});

		it('should convert italic _text_ to *text*', () => {
			const result = jiraToMd('_italic_');
			assert.ok(result.output.includes('*italic*'));
		});

		it('should convert strikethrough -text- to ~~text~~', () => {
			const result = jiraToMd('-struck-');
			assert.ok(result.output.includes('~~struck~~'));
		});

		it('should convert inline code {{code}} to `code`', () => {
			const result = jiraToMd('{{code}}');
			assert.ok(result.output.includes('`code`'));
		});

		it('should handle bold with surrounding text', () => {
			const result = jiraToMd('Hello *world* today');
			assert.ok(result.output.includes('**world**'));
			assert.ok(result.output.includes('Hello'));
			assert.ok(result.output.includes('today'));
		});
	});

	// 4. Jira-only elements
	describe('jira-only elements', () => {
		it('should convert underline +text+ to <u>text</u>', () => {
			const result = jiraToMd('+underlined+');
			assert.ok(result.output.includes('<u>underlined</u>'));
		});

		it('should convert superscript ^text^ to <sup>text</sup>', () => {
			const result = jiraToMd('^super^');
			assert.ok(result.output.includes('<sup>super</sup>'));
		});

		it('should convert subscript ~text~ to <sub>text</sub>', () => {
			const result = jiraToMd('~sub~');
			assert.ok(result.output.includes('<sub>sub</sub>'));
		});

		it('should strip color and keep content', () => {
			const result = jiraToMd('{color:red}text{color}');
			assert.ok(result.output.includes('text'));
			assert.ok(!result.output.includes('{color'));
			assert.ok(!result.output.includes('red'));
		});

		it('should convert panel with title to blockquote with bold title', () => {
			const result = jiraToMd('{panel:title=Title}\ncontent\n{panel}');
			assert.ok(result.output.includes('> **Title**'));
			assert.ok(result.output.includes('> content'));
		});

		it('should convert panel without title to blockquote', () => {
			const result = jiraToMd('{panel}\ncontent\n{panel}');
			assert.ok(result.output.includes('> content'));
			assert.ok(!result.output.includes('**'));
		});

		it('should convert mention [~user] to @user', () => {
			const result = jiraToMd('[~john.doe]');
			assert.ok(result.output.includes('@john.doe'));
		});
	});

	// 5. Links and images
	describe('links and images', () => {
		it('should convert [text|url] to [text](url)', () => {
			const result = jiraToMd('[Google|https://google.com]');
			assert.ok(result.output.includes('[Google](https://google.com)'));
		});

		it('should convert bare [url] to [url](url)', () => {
			const result = jiraToMd('[https://example.com]');
			assert.ok(result.output.includes('[https://example.com](https://example.com)'));
		});

		it('should convert !image.png! to ![](image.png)', () => {
			const result = jiraToMd('!image.png!');
			assert.ok(result.output.includes('![](image.png)'));
		});

		it('should convert full URL images', () => {
			const result = jiraToMd('!https://example.com/img.jpg!');
			assert.ok(result.output.includes('![](https://example.com/img.jpg)'));
		});
	});

	// 6. Code blocks
	describe('code blocks', () => {
		it('should convert {code}..{code} to triple backtick block', () => {
			const result = jiraToMd('{code}\nconst x = 1;\n{code}');
			assert.ok(result.output.includes('```\n'));
			assert.ok(result.output.includes('const x = 1;'));
			assert.ok(result.output.includes('\n```\n'));
		});

		it('should convert {code:javascript}..{code} to backtick with language', () => {
			const result = jiraToMd('{code:javascript}\nlet y = 2;\n{code}');
			assert.ok(result.output.includes('```javascript\n'));
			assert.ok(result.output.includes('let y = 2;'));
		});

		it('should convert {noformat}..{noformat} to triple backtick (no language)', () => {
			const result = jiraToMd('{noformat}\nraw text *here*\n{noformat}');
			assert.ok(result.output.includes('```\n'));
			assert.ok(result.output.includes('raw text *here*'));
		});

		it('should handle code block with language=js param', () => {
			const result = jiraToMd('{code:language=js|title=Example}\ncode here\n{code}');
			assert.ok(result.output.includes('```js\n'));
			assert.ok(result.output.includes('code here'));
		});
	});

	// 7. Quote blocks
	describe('quote blocks', () => {
		it('should convert {quote}text{quote} to > text', () => {
			const result = jiraToMd('{quote}\nquoted text\n{quote}');
			assert.ok(result.output.includes('> quoted text'));
		});

		it('should convert bq. text to > text', () => {
			const result = jiraToMd('bq. This is a quote');
			assert.ok(result.output.includes('> This is a quote'));
		});

		it('should preserve inline formatting inside quotes', () => {
			const result = jiraToMd('{quote}\n*bold* inside quote\n{quote}');
			assert.ok(result.output.includes('**bold**'));
		});
	});

	// 8. Lists
	describe('lists', () => {
		it('should convert unordered list * item to - item', () => {
			const result = jiraToMd('* item 1\n* item 2\n* item 3');
			assert.ok(result.output.includes('- item 1'));
			assert.ok(result.output.includes('- item 2'));
			assert.ok(result.output.includes('- item 3'));
		});

		it('should convert ordered list # item to 1. item', () => {
			const result = jiraToMd('# first\n# second');
			assert.ok(result.output.includes('1. first'));
			assert.ok(result.output.includes('1. second'));
		});

		it('should convert nested unordered list ** item to indented sub-list', () => {
			const result = jiraToMd('* parent\n** child');
			assert.ok(result.output.includes('- parent'));
			assert.ok(result.output.includes('  - child'));
		});

		it('should convert mixed nested list #* to ordered parent with unordered child', () => {
			const result = jiraToMd('# parent\n#* child');
			assert.ok(result.output.includes('1. parent'));
			assert.ok(result.output.includes('   - child'));
		});

		it('should convert deeply nested unordered list', () => {
			const result = jiraToMd('* level 1\n** level 2\n*** level 3');
			assert.ok(result.output.includes('- level 1'));
			assert.ok(result.output.includes('  - level 2'));
			assert.ok(result.output.includes('    - level 3'));
		});
	});

	// 9. Tables
	describe('tables', () => {
		it('should convert header row ||H1||H2|| + data row |a|b| to MD table', () => {
			const result = jiraToMd('||H1||H2||\n|a|b|');
			assert.ok(result.output.includes('| H1 | H2 |'));
			assert.ok(result.output.includes('| --- | --- |'));
			assert.ok(result.output.includes('| a | b |'));
		});

		it('should produce separator row after header', () => {
			const result = jiraToMd('||Col1||Col2||\n|val1|val2|');
			const lines = result.output.trim().split('\n');
			assert.ok(lines.length >= 3, 'should have header, separator, and data rows');
			assert.match(lines[1], /^\|[\s-|]+\|$/, 'second line should be separator');
		});
	});

	// 10. Other block elements
	describe('other block elements', () => {
		it('should convert ---- to ---', () => {
			const result = jiraToMd('----');
			assert.ok(result.output.includes('---'));
		});

		it('should convert longer dashes ------', () => {
			const result = jiraToMd('------');
			assert.ok(result.output.includes('---'));
		});

		it('should convert \\\\ line break to two-space + newline', () => {
			const result = jiraToMd('before\\\\after');
			assert.ok(result.output.includes('  \n'), 'should contain two-space hard break');
		});
	});

	// 11. Resilience tests
	describe('resilience', () => {
		it('should handle empty string without throwing', () => {
			const result = jiraToMd('');
			assert.ok(typeof result.output === 'string');
			assert.ok(Array.isArray(result.warnings));
		});

		it('should handle null input without throwing', () => {
			const result = jiraToMd(null);
			assert.ok(typeof result.output === 'string');
			assert.ok(Array.isArray(result.warnings));
		});

		it('should handle undefined input without throwing', () => {
			const result = jiraToMd(undefined);
			assert.ok(typeof result.output === 'string');
			assert.ok(Array.isArray(result.warnings));
		});

		it('should handle unclosed {code} macro without throwing', () => {
			const result = jiraToMd('{code}\nsome text without closing');
			assert.ok(typeof result.output === 'string');
			assert.ok(result.warnings.some(w => w.includes('Unclosed')));
		});

		it('should handle unclosed {quote} macro without throwing', () => {
			const result = jiraToMd('{quote}\nquoted text without closing');
			assert.ok(typeof result.output === 'string');
			assert.ok(result.warnings.some(w => w.includes('Unclosed')));
		});

		it('should handle unclosed {panel} macro without throwing', () => {
			const result = jiraToMd('{panel:title=Test}\npanel content');
			assert.ok(typeof result.output === 'string');
			assert.ok(result.warnings.some(w => w.includes('Unclosed')));
		});

		it('should preserve unmatched delimiters as literal text with warning', () => {
			const result = jiraToMd('*unmatched');
			assert.ok(typeof result.output === 'string');
			assert.ok(result.output.includes('*') || result.output.includes('\\*'));
			assert.ok(result.warnings.some(w => w.includes('Unmatched')));
		});
	});

	// 12. Warning/edge case tests
	describe('warnings and edge cases', () => {
		it('should emit warning for unknown macros', () => {
			const result = jiraToMd('{status:color=green}');
			assert.ok(result.warnings.some(w => w.includes('Unknown macro')));
		});

		it('should preserve unknown macro text in output', () => {
			const result = jiraToMd('{status:color=green}');
			assert.ok(result.output.includes('{status:'));
		});

		it('should handle CRLF line endings', () => {
			const result = jiraToMd('h1. Hello\r\n\r\nParagraph');
			assert.ok(result.output.includes('# Hello'));
			assert.ok(result.output.includes('Paragraph'));
		});

		it('should handle multiple blocks separated by blank lines', () => {
			const result = jiraToMd('h1. Title\n\nA paragraph\n\n----');
			assert.ok(result.output.includes('# Title'));
			assert.ok(result.output.includes('A paragraph'));
			assert.ok(result.output.includes('---'));
		});

		it('should output trailing newline', () => {
			const result = jiraToMd('hello');
			assert.match(result.output, /\n$/);
		});

		it('should handle inline formatting inside headings', () => {
			const result = jiraToMd('h2. *bold* heading');
			assert.ok(result.output.includes('## '));
			assert.ok(result.output.includes('**bold**'));
		});

		it('should handle empty warnings array for clean input', () => {
			const result = jiraToMd('h1. Simple');
			assert.deepStrictEqual(result.warnings, []);
		});
	});
});
