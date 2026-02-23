import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseJira } from '../src/parsers/jira-parser.js';

describe('parseJira', () => {
	// 1. Empty input
	describe('empty input', () => {
		it('returns empty root for empty string', () => {
			const result = parseJira('');
			assert.deepStrictEqual(result.root, { type: 'root', children: [] });
			assert.deepStrictEqual(result.warnings, []);
		});

		it('returns empty root for whitespace-only input', () => {
			const result = parseJira('   \n\n  ');
			assert.deepStrictEqual(result.root, { type: 'root', children: [] });
		});

		it('returns empty root for null/undefined', () => {
			const result = parseJira(null);
			assert.deepStrictEqual(result.root, { type: 'root', children: [] });
		});
	});

	// 2. Headings
	describe('headings', () => {
		it('parses h1 through h6', () => {
			for (let i = 1; i <= 6; i++) {
				const result = parseJira(`h${i}. Heading ${i}`);
				assert.equal(result.root.children.length, 1);
				assert.equal(result.root.children[0].type, 'heading');
				assert.equal(result.root.children[0].depth, i);
				assert.equal(result.root.children[0].children[0].value, `Heading ${i}`);
			}
		});

		it('requires space after period', () => {
			const result = parseJira('h1.NoSpace');
			assert.equal(result.root.children[0].type, 'paragraph');
		});

		it('parses inline formatting inside headings', () => {
			const result = parseJira('h2. *bold* heading');
			const heading = result.root.children[0];
			assert.equal(heading.type, 'heading');
			assert.equal(heading.depth, 2);
			const strong = heading.children.find(n => n.type === 'strong');
			assert.ok(strong, 'heading should contain a strong node');
		});
	});

	// 3. Paragraphs
	describe('paragraphs', () => {
		it('parses a single paragraph', () => {
			const result = parseJira('Hello world');
			assert.equal(result.root.children.length, 1);
			assert.equal(result.root.children[0].type, 'paragraph');
			assert.equal(result.root.children[0].children[0].value, 'Hello world');
		});

		it('separates paragraphs by blank lines', () => {
			const result = parseJira('First paragraph\n\nSecond paragraph');
			assert.equal(result.root.children.length, 2);
			assert.equal(result.root.children[0].type, 'paragraph');
			assert.equal(result.root.children[1].type, 'paragraph');
		});
	});

	// 4. Bold
	describe('bold', () => {
		it('parses *bold*', () => {
			const result = parseJira('*bold text*');
			const para = result.root.children[0];
			const strong = para.children.find(n => n.type === 'strong');
			assert.ok(strong);
			assert.equal(strong.children[0].value, 'bold text');
		});
	});

	// 5. Italic
	describe('italic', () => {
		it('parses _italic_', () => {
			const result = parseJira('_italic text_');
			const para = result.root.children[0];
			const em = para.children.find(n => n.type === 'emphasis');
			assert.ok(em);
			assert.equal(em.children[0].value, 'italic text');
		});
	});

	// 6. Strikethrough
	describe('strikethrough', () => {
		it('parses -strikethrough-', () => {
			const result = parseJira('-struck text-');
			const para = result.root.children[0];
			const del = para.children.find(n => n.type === 'delete');
			assert.ok(del);
			assert.equal(del.children[0].value, 'struck text');
		});
	});

	// 7. Underline
	describe('underline', () => {
		it('parses +underline+', () => {
			const result = parseJira('+underlined+');
			const para = result.root.children[0];
			const u = para.children.find(n => n.type === 'underline');
			assert.ok(u);
			assert.equal(u.children[0].value, 'underlined');
		});
	});

	// 8. Superscript
	describe('superscript', () => {
		it('parses ^superscript^', () => {
			const result = parseJira('^super^');
			const para = result.root.children[0];
			const sup = para.children.find(n => n.type === 'superscript');
			assert.ok(sup);
			assert.equal(sup.children[0].value, 'super');
		});
	});

	// 9. Subscript
	describe('subscript', () => {
		it('parses ~subscript~', () => {
			const result = parseJira('~sub~');
			const para = result.root.children[0];
			const sub = para.children.find(n => n.type === 'subscript');
			assert.ok(sub);
			assert.equal(sub.children[0].value, 'sub');
		});
	});

	// 10. Inline code
	describe('inline code', () => {
		it('parses {{code}}', () => {
			const result = parseJira('some {{inline code}} here');
			const para = result.root.children[0];
			const code = para.children.find(n => n.type === 'inlineCode');
			assert.ok(code);
			assert.equal(code.value, 'inline code');
		});

		it('does not parse formatting inside inline code', () => {
			const result = parseJira('{{*not bold*}}');
			const para = result.root.children[0];
			const code = para.children.find(n => n.type === 'inlineCode');
			assert.ok(code);
			assert.equal(code.value, '*not bold*');
		});
	});

	// 11. Links
	describe('links', () => {
		it('parses [text|url]', () => {
			const result = parseJira('[Google|https://google.com]');
			const para = result.root.children[0];
			const link = para.children.find(n => n.type === 'link');
			assert.ok(link);
			assert.equal(link.url, 'https://google.com');
			assert.equal(link.children[0].value, 'Google');
		});

		it('parses [url] bare link', () => {
			const result = parseJira('[https://example.com]');
			const para = result.root.children[0];
			const link = para.children.find(n => n.type === 'link');
			assert.ok(link);
			assert.equal(link.url, 'https://example.com');
			assert.equal(link.children[0].value, 'https://example.com');
		});
	});

	// 12. Mentions
	describe('mentions', () => {
		it('parses [~username]', () => {
			const result = parseJira('[~john.doe]');
			const para = result.root.children[0];
			const mention = para.children.find(n => n.type === 'mention');
			assert.ok(mention);
			assert.equal(mention.value, 'john.doe');
		});
	});

	// 13. Images
	describe('images', () => {
		it('parses !url!', () => {
			const result = parseJira('!image.png!');
			const para = result.root.children[0];
			const img = para.children.find(n => n.type === 'image');
			assert.ok(img);
			assert.equal(img.url, 'image.png');
		});

		it('parses full URL images', () => {
			const result = parseJira('!https://example.com/img.jpg!');
			const para = result.root.children[0];
			const img = para.children.find(n => n.type === 'image');
			assert.ok(img);
			assert.equal(img.url, 'https://example.com/img.jpg');
		});
	});

	// 14. Code blocks
	describe('code blocks', () => {
		it('parses {code} with no language', () => {
			const result = parseJira('{code}\nconst x = 1;\n{code}');
			const code = result.root.children[0];
			assert.equal(code.type, 'code');
			assert.equal(code.lang, null);
			assert.equal(code.value, 'const x = 1;');
		});

		it('parses {code:javascript} shorthand', () => {
			const result = parseJira('{code:javascript}\nlet y = 2;\n{code}');
			const code = result.root.children[0];
			assert.equal(code.type, 'code');
			assert.equal(code.lang, 'javascript');
			assert.equal(code.value, 'let y = 2;');
		});

		it('does not parse inline formatting inside code blocks', () => {
			const result = parseJira('{code}\n*not bold* _not italic_\n{code}');
			const code = result.root.children[0];
			assert.equal(code.type, 'code');
			assert.equal(code.value, '*not bold* _not italic_');
		});
	});

	// 15. Code block with params
	describe('code block with params', () => {
		it('parses {code:language=js|title=Example}', () => {
			const result = parseJira('{code:language=js|title=Example}\ncode here\n{code}');
			const code = result.root.children[0];
			assert.equal(code.type, 'code');
			assert.equal(code.lang, 'js');
		});
	});

	// 16. Noformat blocks
	describe('noformat', () => {
		it('parses {noformat} blocks', () => {
			const result = parseJira('{noformat}\nraw text *here*\n{noformat}');
			const code = result.root.children[0];
			assert.equal(code.type, 'code');
			assert.equal(code.lang, null);
			assert.equal(code.value, 'raw text *here*');
		});
	});

	// 17. Quote blocks
	describe('quote blocks', () => {
		it('parses {quote} with inline content', () => {
			const result = parseJira('{quote}\n*bold* inside quote\n{quote}');
			const quote = result.root.children[0];
			assert.equal(quote.type, 'blockquote');
			assert.ok(quote.children.length > 0);
			const para = quote.children[0];
			assert.equal(para.type, 'paragraph');
			const strong = para.children.find(n => n.type === 'strong');
			assert.ok(strong, 'quote content should have inline formatting parsed');
		});
	});

	// 18. Panel blocks
	describe('panel blocks', () => {
		it('parses {panel:title=MyPanel}', () => {
			const result = parseJira('{panel:title=My Panel}\nPanel content\n{panel}');
			const panel = result.root.children[0];
			assert.equal(panel.type, 'panel');
			assert.equal(panel.params.title, 'My Panel');
			assert.ok(panel.children.length > 0);
		});

		it('parses {panel} without params', () => {
			const result = parseJira('{panel}\nSimple panel\n{panel}');
			const panel = result.root.children[0];
			assert.equal(panel.type, 'panel');
		});
	});

	// 19. Unordered lists
	describe('unordered lists', () => {
		it('parses flat unordered list', () => {
			const result = parseJira('* item 1\n* item 2\n* item 3');
			const list = result.root.children[0];
			assert.equal(list.type, 'list');
			assert.equal(list.ordered, false);
			assert.equal(list.children.length, 3);
			assert.equal(list.children[0].type, 'listItem');
		});

		it('parses nested unordered list', () => {
			const result = parseJira('* item 1\n** nested\n* item 2');
			const list = result.root.children[0];
			assert.equal(list.type, 'list');
			assert.equal(list.children.length, 2);
			const firstItem = list.children[0];
			assert.equal(firstItem.children.length, 2);
			const subList = firstItem.children[1];
			assert.equal(subList.type, 'list');
			assert.equal(subList.ordered, false);
		});
	});

	// 20. Ordered lists
	describe('ordered lists', () => {
		it('parses flat ordered list', () => {
			const result = parseJira('# item 1\n# item 2');
			const list = result.root.children[0];
			assert.equal(list.type, 'list');
			assert.equal(list.ordered, true);
			assert.equal(list.children.length, 2);
		});

		it('parses nested ordered list', () => {
			const result = parseJira('# item 1\n## nested\n# item 2');
			const list = result.root.children[0];
			assert.equal(list.type, 'list');
			assert.equal(list.ordered, true);
			const firstItem = list.children[0];
			const subList = firstItem.children.find(c => c.type === 'list');
			assert.ok(subList);
			assert.equal(subList.ordered, true);
		});
	});

	// 21. Mixed nested lists
	describe('mixed nested lists', () => {
		it('parses *# (ordered inside unordered)', () => {
			const result = parseJira('* item\n*# sub-ordered');
			const list = result.root.children[0];
			assert.equal(list.type, 'list');
			assert.equal(list.ordered, false);
			const firstItem = list.children[0];
			const subList = firstItem.children.find(c => c.type === 'list');
			assert.ok(subList);
			assert.equal(subList.ordered, true);
		});

		it('parses #* (unordered inside ordered)', () => {
			const result = parseJira('# item\n#* sub-unordered');
			const list = result.root.children[0];
			assert.equal(list.type, 'list');
			assert.equal(list.ordered, true);
			const firstItem = list.children[0];
			const subList = firstItem.children.find(c => c.type === 'list');
			assert.ok(subList);
			assert.equal(subList.ordered, false);
		});
	});

	// 22. Tables
	describe('tables', () => {
		it('parses table with headers and data rows', () => {
			const result = parseJira('||Name||Age||\n|Alice|30|\n|Bob|25|');
			const table = result.root.children[0];
			assert.equal(table.type, 'table');
			assert.equal(table.children.length, 3);

			const headerRow = table.children[0];
			assert.equal(headerRow.type, 'tableRow');
			assert.equal(headerRow.isHeader, true);
			assert.equal(headerRow.children.length, 2);
			assert.equal(headerRow.children[0].isHeader, true);

			const dataRow = table.children[1];
			assert.equal(dataRow.isHeader, false);
			assert.equal(dataRow.children.length, 2);
		});
	});

	// 23. Horizontal rules
	describe('horizontal rules', () => {
		it('parses ---- as thematic break', () => {
			const result = parseJira('----');
			assert.equal(result.root.children[0].type, 'thematicBreak');
		});

		it('parses longer dashes', () => {
			const result = parseJira('------');
			assert.equal(result.root.children[0].type, 'thematicBreak');
		});
	});

	// 24. bq. blockquotes
	describe('bq. blockquotes', () => {
		it('parses bq. single-line blockquote', () => {
			const result = parseJira('bq. This is a quote');
			const bq = result.root.children[0];
			assert.equal(bq.type, 'blockquote');
			assert.equal(bq.children[0].type, 'paragraph');
			const text = bq.children[0].children[0];
			assert.equal(text.value, 'This is a quote');
		});
	});

	// 25. Line breaks
	describe('line breaks', () => {
		it('parses \\\\ as break', () => {
			const result = parseJira('before\\\\after');
			const para = result.root.children[0];
			const br = para.children.find(n => n.type === 'break');
			assert.ok(br);
		});
	});

	// 26. Unmatched delimiters
	describe('unmatched delimiters', () => {
		it('preserves unmatched * as literal text with warning', () => {
			const result = parseJira('*unmatched');
			const para = result.root.children[0];
			assert.equal(para.children[0].type, 'text');
			assert.ok(para.children[0].value.includes('*'));
			assert.ok(result.warnings.some(w => w.includes('Unmatched')));
		});

		it('preserves delimiter with spaces as literal text', () => {
			// "* " at line start matches as a list, so test mid-line
			const result = parseJira('text * not bold * more');
			const para = result.root.children[0];
			// The * chars are not delimiters (space-adjacent), so they stay as text
			const fullText = para.children.map(n => n.value || '').join('');
			assert.ok(fullText.includes('*'));
		});
	});

	// 27. Unknown macros
	describe('unknown macros', () => {
		it('preserves unknown macros as literal text with warning', () => {
			const result = parseJira('{status:color=green}');
			const para = result.root.children[0];
			assert.ok(result.warnings.some(w => w.includes('Unknown macro')));
			const text = para.children.find(n => n.type === 'text');
			assert.ok(text.value.includes('{status:'));
		});
	});

	// 28. Nested list IR structure
	describe('nested list IR structure', () => {
		it('produces strictly nested tree (not flat with depth)', () => {
			const result = parseJira('* level 1\n** level 2\n*** level 3');
			const list = result.root.children[0];
			assert.equal(list.type, 'list');

			// First item should have a sub-list
			const item1 = list.children[0];
			assert.equal(item1.type, 'listItem');

			const subList = item1.children.find(c => c.type === 'list');
			assert.ok(subList, 'level-1 item should contain a nested list');

			const subItem = subList.children[0];
			assert.equal(subItem.type, 'listItem');

			const subSubList = subItem.children.find(c => c.type === 'list');
			assert.ok(subSubList, 'level-2 item should contain a nested list');
		});
	});

	// 29. CRLF normalization
	describe('CRLF normalization', () => {
		it('normalizes CRLF to LF', () => {
			const result = parseJira('Line 1\r\n\r\nLine 2');
			assert.equal(result.root.children.length, 2);
			assert.equal(result.root.children[0].type, 'paragraph');
			assert.equal(result.root.children[1].type, 'paragraph');
		});

		it('normalizes bare CR to LF', () => {
			const result = parseJira('Line 1\r\rLine 2');
			assert.equal(result.root.children.length, 2);
		});
	});

	// 30. Combined formatting
	describe('combined formatting', () => {
		it('parses bold inside a paragraph with surrounding text', () => {
			const result = parseJira('Hello *world* today');
			const para = result.root.children[0];
			assert.equal(para.children.length, 3);
			assert.equal(para.children[0].type, 'text');
			assert.equal(para.children[0].value, 'Hello ');
			assert.equal(para.children[1].type, 'strong');
			assert.equal(para.children[2].type, 'text');
			assert.equal(para.children[2].value, ' today');
		});
	});

	// 31. Unclosed macro does not hang (infinite loop fix)
	describe('unclosed macros', () => {
		it('does not hang on unclosed {code}', () => {
			const result = parseJira('{code}\nsome content without closing');
			assert.ok(result.warnings.some(w => w.includes('Unclosed')));
			assert.ok(result.root.children.length > 0);
		});

		it('does not hang on unclosed {quote}', () => {
			const result = parseJira('{quote}\nquoted text without closing');
			assert.ok(result.warnings.some(w => w.includes('Unclosed')));
		});

		it('does not hang on unclosed {panel}', () => {
			const result = parseJira('{panel:title=Test}\npanel content');
			assert.ok(result.warnings.some(w => w.includes('Unclosed')));
		});
	});

	// 32. Escaped pipes in table cells
	describe('escaped pipes in tables', () => {
		it('handles escaped pipes in data cells', () => {
			const result = parseJira('|cell with \\| pipe|normal|');
			const table = result.root.children[0];
			assert.equal(table.children[0].children.length, 2);
			const firstCell = table.children[0].children[0];
			const textContent = firstCell.children.map(c => c.value || '').join('');
			assert.ok(textContent.includes('|'));
		});
	});

	// 33. Backslash escapes for } and ]
	describe('backslash escapes', () => {
		it('unescapes \\} to }', () => {
			const result = parseJira('text \\} more');
			const para = result.root.children[0];
			const textContent = para.children.map(c => c.value || '').join('');
			assert.ok(textContent.includes('}'));
			assert.ok(!textContent.includes('\\'));
		});

		it('unescapes \\] to ]', () => {
			const result = parseJira('text \\] more');
			const para = result.root.children[0];
			const textContent = para.children.map(c => c.value || '').join('');
			assert.ok(textContent.includes(']'));
			assert.ok(!textContent.includes('\\'));
		});
	});

	// 34. Mixed top-level list types are separate lists
	describe('mixed top-level list types', () => {
		it('splits * and # at top level into separate lists', () => {
			const result = parseJira('* unordered\n# ordered');
			assert.equal(result.root.children.length, 2);
			assert.equal(result.root.children[0].type, 'list');
			assert.equal(result.root.children[0].ordered, false);
			assert.equal(result.root.children[1].type, 'list');
			assert.equal(result.root.children[1].ordered, true);
		});
	});
});
