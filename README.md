# jmc — Jira/Markdown Converter

CLI tool to convert between Markdown and Jira wiki markup.

## Install

```bash
npm install -g @falldownthesystem/jira-md-converter
```

Or link locally for development:

```bash
npm link
```

## Usage

### Markdown to Jira

```bash
# From a file
jmc to-jira input.md

# From stdin
cat input.md | jmc to-jira

# Write to a file
jmc to-jira input.md -o output.jira
```

### Jira to Markdown

```bash
# From a file
jmc to-md input.jira

# From stdin
cat input.jira | jmc to-md

# Write to a file
jmc to-md input.jira -o output.md
```

### Options

| Option | Description |
| --- | --- |
| `-o, --output <path>` | Write output to a file instead of stdout |
| `-V, --version` | Output the version number |
| `-h, --help` | Display help for command |

## Format References

- [Markdown Cheatsheet](https://github.com/adam-p/markdown-here/wiki/Markdown-Cheatsheet)
- [GitHub Flavored Markdown Spec](https://github.github.com/gfm/)
- [Jira Text Formatting Notation](https://jira.atlassian.com/secure/WikiRendererHelpAction.jspa?section=all)
- [Confluence Wiki Markup](https://confluence.atlassian.com/doc/confluence-wiki-markup-251003035.html)

## License

[ISC](LICENSE)
