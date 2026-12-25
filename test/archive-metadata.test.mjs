import { describe, it, expect } from 'vitest';
import AdmZip from 'adm-zip';
import {
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const ID = 'fixture-template@1.0.0';
const HISTORICAL_ID = 'historical-template@0.1.0';
const EXPECTED_RANGE = '^2.0.0';
const OLD_RANGE = '^1.0.0';

const TYPESCRIPT_ARCHIVE = `${ID}.cta`;
const CICERO_ARCHIVE = `${ID}-cicero.cta`;

const preload = `
const Module = require('node:module');
const originalLoad = Module._load;

class Transformer {
    fromMarkdown() { return {}; }
    toHtml() { return '<html></html>'; }
}

const metadata = {
    getName: () => 'fixture-template',
    getDisplayName: () => 'Fixture Template',
    getDescription: () => 'Archive validation fixture',
    getVersion: () => '1.0.0',
    getCiceroVersion: () => '^2.0.0',
    getTemplateType: () => 'contract',
    getLogo: () => null,
    getAuthor: () => null,
    getREADME: () => '# Fixture',
    getSample: () => 'Fixture sample',
};

const template = {
    getIdentifier: () => 'fixture-template@1.0.0',
    getName: () => 'fixture-template',
    getHash: () => 'fixture-hash',
    getMetadata: () => metadata,
    getTemplateModel: () => ({
        accept: () => {},
        getModelFile: () => ({
            accept: () => {},
        }),
    }),
    getModelManager: () => ({
        getModels: () => [{
            name: 'fixture',
            content: 'namespace fixture',
        }],
    }),
    getRequestTypes: () => [],
    getResponseTypes: () => [],
    getStateTypes: () => [],
    getEmitTypes: () => [],
    toArchive: async target => {
        const fs = require('node:fs');
        const path = require('node:path');
        return fs.readFileSync(
            path.join(__dirname, 'generated-' + target + '.cta')
        );
    },
};

Module._load = function (name, parent, isMain) {
    if (name === '@accordproject/cicero-core') {
        return {
            Template: {
                fromDirectory: async () => template,
            },
        };
    }

    if (name === '@accordproject/concerto-codegen') {
        return { CodeGen: { PlantUMLVisitor: class {} } };
    }

    if (name === '@accordproject/concerto-util') {
        return {
            FileWriter: class {
                openFile(path) {
                    this.path = path;
                    require('node:fs').writeFileSync(path, '');
                }

                writeLine(indent, value) {
                    require('node:fs').appendFileSync(
                        this.path,
                        String(value) + String.fromCharCode(10)
                    );
                }

                closeFile() {}
            },
        };
    }

    if (name === '@accordproject/markdown-html') {
        return { HtmlTransformer: Transformer };
    }

    if (name === '@accordproject/markdown-cicero') {
        return { CiceroMarkTransformer: Transformer };
    }

    if (name === 'nunjucks') {
        return {
            configure: () => {},
            render: () => '<html></html>',
        };
    }

    if (name === 'jsdom' || name === 'jquery') {
        return {};
    }

    return originalLoad.call(this, name, parent, isMain);
};
`;

function createArchive(path, mode) {
    if (mode === 'corrupt') {
        writeFileSync(path, 'not a zip archive');
        return;
    }

    const zip = new AdmZip();

    if (mode === 'missing-manifest') {
        zip.addFile('README.md', Buffer.from('Fixture'));
    } else if (mode === 'malformed-manifest') {
        zip.addFile('package.json', Buffer.from('{invalid json'));
    } else {
        const manifest = {
            name: 'fixture-template',
            version: '1.0.0',
            accordproject: {
                template: 'contract',
            },
        };

        if (mode !== 'missing-cicero') {
            manifest.accordproject.cicero =
                mode === 'mismatch' ? OLD_RANGE : EXPECTED_RANGE;
        }

        zip.addFile(
            'package.json',
            Buffer.from(JSON.stringify(manifest))
        );
    }

    zip.writeZip(path);
}

function runFixture(tsMode, ciceroMode, assertions, generate = []) {
    const fixture = mkdtempSync(join(tmpdir(), 'archive-metadata-'));

    try {
        const src = join(fixture, 'src', 'fixture-template');
        const build = join(fixture, 'build');
        const archives = join(build, 'archives');

        mkdirSync(src, { recursive: true });
        mkdirSync(archives, { recursive: true });
        mkdirSync(join(fixture, 'assets'), { recursive: true });

        writeFileSync(
            join(src, 'package.json'),
            JSON.stringify({
                name: 'fixture-template',
                version: '1.0.0',
                accordproject: {
                    template: 'contract',
                    cicero: EXPECTED_RANGE,
                },
            })
        );

        writeFileSync(join(src, 'sample.json'), '{}');
        writeFileSync(join(fixture, 'styles.css'), '');
        writeFileSync(join(fixture, '_headers'), '');
        writeFileSync(join(build, `${ID}.html`), '<html></html>');

        createArchive(join(archives, TYPESCRIPT_ARCHIVE), tsMode);
        createArchive(join(archives, CICERO_ARCHIVE), ciceroMode);

        const indexPath = join(build, 'template-library.json');

        const previousIndex = JSON.stringify({
            [ID]: {
                name: 'fixture-template',
                displayName: 'Fixture Template',
                version: '1.0.0',
                ciceroVersion: OLD_RANGE,
            },
            [HISTORICAL_ID]: {
                name: 'historical-template',
                displayName: 'Historical Template',
                version: '0.1.0',
                ciceroVersion: '^0.12.0',
            },
        }, null, 4);

        writeFileSync(indexPath, previousIndex);

        const archivePaths = [
            join(archives, TYPESCRIPT_ARCHIVE),
            join(archives, CICERO_ARCHIVE),
        ];

        const originalArchives = archivePaths.map(
            path => readFileSync(path)
        );

        const targets = ['typescript', 'es6'];

        for (let i = 0; i < targets.length; i++) {
            if (generate.includes(targets[i])) {
                writeFileSync(
                    join(fixture, `generated-${targets[i]}.cta`),
                    originalArchives[i]
                );
                rmSync(archivePaths[i]);
            }
        }

        copyFileSync(
            join(ROOT, 'run.js'),
            join(fixture, 'run.js')
        );

        const validator = join(ROOT, 'archive-metadata.js');

        if (existsSync(validator)) {
            copyFileSync(
                validator,
                join(fixture, 'archive-metadata.js')
            );
        }

        const preloadPath = join(fixture, 'fixture-preload.cjs');
        writeFileSync(preloadPath, preload);

        const env = {
            ...process.env,
            NODE_PATH: join(ROOT, 'node_modules'),
            SKIP_DROPDOWNS: 'true',
            SERVER_ROOT: 'https://example.invalid',
            BUILD_CONCURRENCY: '1',
        };

        for (const key of [
            'DELETE_ALL',
            'FORCE_CREATE_ARCHIVE',
            'SKIP_GENERATION',
            'ADD_VSCODE_BUTTON',
        ]) {
            delete env[key];
        }

        const result = spawnSync(
            process.execPath,
            ['--require', preloadPath, join(fixture, 'run.js')],
            {
                cwd: fixture,
                env,
                encoding: 'utf8',
                timeout: 30000,
                windowsHide: true,
            }
        );

        expect(result.error).toBeUndefined();

        for (let i = 0; i < archivePaths.length; i++) {
            expect(readFileSync(archivePaths[i])).toEqual(
                originalArchives[i]
            );
        }

        assertions({
            status: result.status,
            output: `${result.stdout}\n${result.stderr}`,
            previousIndex,
            currentIndex: readFileSync(indexPath, 'utf8'),
        });
    } finally {
        rmSync(fixture, { recursive: true, force: true });
    }
}

describe('archive metadata publication validation', () => {
    it('accepts matching archives and preserves historical metadata', () => {
        runFixture('match', 'match', result => {
            expect(result.status, result.output).toBe(0);

            const index = JSON.parse(result.currentIndex);

            expect(index[ID].ciceroVersion, result.output).toBe(EXPECTED_RANGE);
            expect(index[HISTORICAL_ID].ciceroVersion).toBe('^0.12.0');
        });
    }, 35000);

    const cases = [
        {
            name: 'rejects TypeScript archive mismatch',
            ts: 'mismatch',
            cicero: 'match',
            archive: TYPESCRIPT_ARCHIVE,
        },
        {
            name: 'rejects Cicero archive mismatch',
            ts: 'match',
            cicero: 'mismatch',
            archive: CICERO_ARCHIVE,
        },
        {
            name: 'rejects missing archive manifest',
            ts: 'missing-manifest',
            cicero: 'match',
            archive: TYPESCRIPT_ARCHIVE,
        },
        {
            name: 'rejects malformed archive manifest',
            ts: 'match',
            cicero: 'malformed-manifest',
            archive: CICERO_ARCHIVE,
        },
        {
            name: 'rejects missing Cicero metadata',
            ts: 'missing-cicero',
            cicero: 'match',
            archive: TYPESCRIPT_ARCHIVE,
        },
        {
            name: 'rejects invalid archive file',
            ts: 'match',
            cicero: 'corrupt',
            archive: CICERO_ARCHIVE,
        },
    ];

    for (const scenario of cases) {
        it(scenario.name, () => {
            runFixture(scenario.ts, scenario.cicero, result => {
                expect(result.status).toBe(1);
                expect(result.output).toContain(scenario.archive);
                expect(result.currentIndex).toBe(result.previousIndex);

                if (
                    scenario.ts === 'mismatch' ||
                    scenario.cicero === 'mismatch'
                ) {
                    expect(result.output).toContain(EXPECTED_RANGE);
                    expect(result.output).toContain(OLD_RANGE);
                }
            });
        }, 35000);
    }
});

describe('newly generated archive metadata validation', () => {
    it('accepts both newly generated matching archives', () => {
        runFixture('match', 'match', result => {
            expect(result.status, result.output).toBe(0);

            const index = JSON.parse(result.currentIndex);

            expect(index[ID].ciceroVersion, result.output).toBe(EXPECTED_RANGE);
            expect(index[HISTORICAL_ID].ciceroVersion).toBe('^0.12.0');
            expect(result.output).toContain('Copied:');
        }, ['typescript', 'es6']);
    }, 35000);

    it('rejects a newly generated TypeScript archive mismatch', () => {
        runFixture('mismatch', 'match', result => {
            expect(result.status).toBe(1);
            expect(result.output).toContain(TYPESCRIPT_ARCHIVE);
            expect(result.output).toContain(EXPECTED_RANGE);
            expect(result.output).toContain(OLD_RANGE);
            expect(result.currentIndex).toBe(result.previousIndex);
        }, ['typescript']);
    }, 35000);

    it('rejects a newly generated Cicero archive mismatch', () => {
        runFixture('match', 'mismatch', result => {
            expect(result.status).toBe(1);
            expect(result.output).toContain(CICERO_ARCHIVE);
            expect(result.output).toContain(EXPECTED_RANGE);
            expect(result.output).toContain(OLD_RANGE);
            expect(result.currentIndex).toBe(result.previousIndex);
        }, ['es6']);
    }, 35000);
});
