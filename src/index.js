#!/usr/bin/env node

import { Command } from 'commander';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import pc from 'picocolors';
import { mdToJira } from './converters/md-to-jira.js';
import { jiraToMd } from './converters/jira-to-md.js';

const program = new Command();

program
	.name('jmc')
	.description('Convert between Markdown and Jira wiki markup')
	.version('0.1.0');

program
	.command('to-jira')
	.description('Convert Markdown to Jira wiki markup')
	.argument('[file]', 'Input Markdown file (reads from stdin if omitted)')
	.option('-o, --output <path>', 'Write output to a file instead of stdout')
	.option('--cloud', 'Use Jira Cloud notation (reserved for future use)')
	.action((file, options) => {
		const input = readInput(file);
		const result = convert(mdToJira, input);
		writeOutput(result.output, options.output);
	});

program
	.command('to-md')
	.description('Convert Jira wiki markup to Markdown')
	.argument('[file]', 'Input Jira markup file (reads from stdin if omitted)')
	.option('-o, --output <path>', 'Write output to a file instead of stdout')
	.option('--cloud', 'Use Jira Cloud notation (reserved for future use)')
	.action((file, options) => {
		const input = readInput(file);
		const result = convert(jiraToMd, input);
		writeOutput(result.output, options.output);
	});

function readInput(file) {
	if (file) {
		if (!existsSync(file)) {
			process.stderr.write(pc.red(`Error: File not found: ${file}\n`));
			process.exit(1);
		}
		try {
			return readFileSync(file, 'utf-8');
		} catch (err) {
			process.stderr.write(pc.red(`Error reading file: ${err.message}\n`));
			process.exit(1);
		}
	}
	try {
		return readFileSync(0, 'utf-8');
	} catch (err) {
		process.stderr.write(pc.red(`Error reading stdin: ${err.message}\n`));
		process.exit(1);
	}
}

function convert(converterFn, input) {
	try {
		const { output, warnings } = converterFn(input);
		printWarnings(warnings);
		return { output };
	} catch (err) {
		process.stderr.write(pc.red(`Error: Conversion failed: ${err.message}\n`));
		process.exit(1);
	}
}

function writeOutput(content, outputPath) {
	if (outputPath) {
		try {
			writeFileSync(outputPath, content, 'utf-8');
		} catch (err) {
			process.stderr.write(pc.red(`Error writing file: ${err.message}\n`));
			process.exit(1);
		}
	} else {
		process.stdout.write(content);
	}
}

function printWarnings(warnings) {
	const unique = [...new Set(warnings)];
	for (const w of unique) {
		process.stderr.write(pc.yellow(`Warning: ${w}\n`));
	}
}

program.parse();
