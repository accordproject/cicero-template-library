import { Template } from '@accordproject/cicero-core';
import { TemplateArchiveProcessor } from '@accordproject/template-engine';
import { describe, it, expect, vi } from 'vitest';
import { readdirSync, existsSync, readFileSync, statSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
let templates = readdirSync(SRC).filter(name => {
    const p = join(SRC, name);
    return statSync(p).isDirectory() && existsSync(join(p, 'package.json'));
});

// Allow filtering templates via TEMPLATES env var (comma-separated)
// Usage: TEMPLATES=acceptance-of-delivery,fragile-goods npm run test:render
if (process.env.TEMPLATES) {
    const filter = new Set(process.env.TEMPLATES.split(',').map(t => t.trim()));
    templates = templates.filter(name => filter.has(name));
    console.log(`\nFiltering to ${templates.length} template(s): ${templates.join(', ')}\n`);
}

// Archived templates (package.json `"archived": true`) are retired and no
// longer expected to compile, render, or trigger. 
const archivedTemplates = templates.filter(name => {
    const packageJson = JSON.parse(readFileSync(join(SRC, name, 'package.json'), 'utf8'));
    return packageJson.archived === true;
});
if (archivedTemplates.length) {
    console.log(`\nSkipping ${archivedTemplates.length} archived template(s): ${archivedTemplates.join(', ')}\n`);
    const archivedSet = new Set(archivedTemplates);
    templates = templates.filter(name => !archivedSet.has(name));
}

// Templates with known upstream @accordproject/template-engine bugs or
// pre-existing sample.json data-shape issues left over from the cicero
// 0.26 migration. it.fails marks them as expected-to-fail: the suite
// stays green while they fail, but will turn red once the issue is
// resolved so we know to remove the entry.
//
// Upstream bug references:
//   bill-of-lading            — markdown-transform#673
//   fixed-interests           — template-engine#147
//   supply-agreement-loc      — template-engine#146
//   volumediscountolist       — template-engine#145
//   volumediscountulist       — template-engine#145
//

const expectedFailures = new Set([
    'bill-of-lading',
    'fixed-interests',
    'supply-agreement-loc',
    'volumediscountolist',
    'volumediscountulist',
]);

// Only templates with compiled logic can be triggered/initialized.
const hasLogic = (templatePath) => existsSync(join(templatePath, 'logic', 'logic.ts'));

const getData = (templatePath, name) => {
    const sampleJsonPath = join(templatePath, 'sample.json');
    expect(existsSync(sampleJsonPath), `${name}: sample.json is missing`).toBe(true);
    return JSON.parse(readFileSync(sampleJsonPath, 'utf8'));
};

const getRequest = (templatePath) => {
    const requestJsonPath = join(templatePath, 'request.json');
    return existsSync(requestJsonPath)
        ? JSON.parse(readFileSync(requestJsonPath, 'utf8'))
        : {};
};

// Precompute per-template metadata once so every describe block below can
// filter without re-reading package.json from disk repeatedly.
const templateInfo = templates.map(name => {
    const templatePath = join(SRC, name);
    return {
        name,
        path: templatePath,
        hasLogic: hasLogic(templatePath),
    };
});

const logicTemplates = templateInfo.filter(t => t.hasLogic);
const templateCache = new Map();
const getTemplate = (templatePath) => {
    if (!templateCache.has(templatePath)) {
        templateCache.set(templatePath, Template.fromDirectory(templatePath, { offline: true }));
    }
    return templateCache.get(templatePath);
};
const isStatefulTemplate = (template) => template.isStateful();
const statefulLogicTemplateNames = new Set(
    (await Promise.all(logicTemplates.map(async ({ name, path: templatePath }) => {
        const template = await getTemplate(templatePath);
        return isStatefulTemplate(template) ? name : null;
    }))).filter(Boolean),
);
const statefulLogicTemplates = logicTemplates.filter(t => statefulLogicTemplateNames.has(t.name));

// Compilation

describe('template compilation', () => {
    for (const name of templates) {
        // Compilation tests should not be expected to fail — compilation errors are
        // critical and should be caught immediately
        it(name, () => {
            const templatePath = join(SRC, name);
            const packageJsonPath = join(templatePath, 'package.json');
            const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));

            // Only test templates that have a compile script
            if (!packageJson.scripts?.compile) {
                return;
            }

            try {
                // Run npm compile from the template directory
                execSync('npm run compile', {
                    cwd: templatePath,
                    stdio: 'pipe',
                });
            } catch (error) {
                throw new Error(`${name}: template compilation failed: ${error.message}`);
            }
        });
    }
});

// Logic type checking
//
// template-engine compiles logic/logic.ts against the types it generates from the
// model, but compileLogic() reports type errors instead of throwing, so logic that
// no longer type-checks still renders and triggers. Template Playground refuses to
// run such logic, so every template with logic must compile without errors.
//
// Templates whose events extend org.accordproject.runtime@0.2.0.Obligation (#527)
// but do not yet set its required $identifier and contract.
const expectedLogicTypeErrors = new Set([
    'certificate-of-incorporation',
    'copyright-license',
    'docusign-connect',
    'docusign-po-failure',
    'fragile-goods',
    'full-payment-upon-demand',
    'installment-sale',
    'lateinvoicewithpayment',
    'payment-upon-delivery',
    'payment-upon-iot',
    'payment-upon-signature',
    'perishable-goods',
    'rental-deposit',
    'servicelevelagreement',
    'supplyagreement',
    'supplyagreement-perishable-goods',
]);

describe('template logic type-checks', () => {
    for (const { name, path: templatePath } of logicTemplates) {
        const test = expectedLogicTypeErrors.has(name) ? it.fails : it;
        test(name, async () => {
            const template = await getTemplate(templatePath);
            const proc = new TemplateArchiveProcessor(template);
            const compiled = await proc.compileLogic();
            const errors = (compiled['logic/logic.ts']?.errors || [])
                .filter(e => e.category === 1)
                .map(e => `TS${e.code} ${e.renderedMessage.split('\n')[0]}`);
            expect(errors, `${name}: logic does not type-check`).toEqual([]);
        }, 60_000);
    }
});

// Replay
//
// The engine passes the time of the request (now) and the UTC offset to the logic. A
// template that reads the clock or the host's time zone instead gives a different answer
// each time the same request is replayed, and cannot run in a sandbox that denies them
// (template-engine#228).

// Runs a template's init and trigger on a host with the given clock and time zone.
const runOnHost = async ({ name, path: templatePath }, { clock, timeZone }) => {
    const template = await getTemplate(templatePath);
    const proc = new TemplateArchiveProcessor(template);
    const data = getData(templatePath, name);
    const request = getRequest(templatePath);
    const previousTimeZone = process.env.TZ;
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(clock) });
    process.env.TZ = timeZone;
    try {
        const now = '2026-03-31T23:30:00.000Z';
        const init = statefulLogicTemplateNames.has(name) ? await proc.init(data, now, 0) : undefined;
        return { init, trigger: await proc.trigger(data, request, init?.state, now, 0) };
    } finally {
        vi.useRealTimers();
        if (previousTimeZone === undefined) {
            delete process.env.TZ;
        } else {
            process.env.TZ = previousTimeZone;
        }
    }
};

describe('template logic gives the same result when replayed', () => {
    for (const template of logicTemplates) {
        it(template.name, async () => {
            const first = await runOnHost(template, { clock: '2026-03-31T23:30:00.000Z', timeZone: 'UTC' });
            const replayed = await runOnHost(template, { clock: '2031-08-15T06:00:00.000Z', timeZone: 'Asia/Tokyo' });
            expect(replayed).toEqual(first);
        }, 60_000);
    }
});

// A sample request only covers one path through the logic, so also check the source,
// including the archived templates.
describe('template logic does not read the clock or the host time zone', () => {
    const denied = /new Date\(\s*\)|\bDate\.now\b|\bdayjs\(\s*\)|\.(?:get|set)(?:FullYear|Month|Date|Day|Hours|Minutes|Seconds|Milliseconds)\(|\.getTimezoneOffset\(/;
    for (const name of [...templates, ...archivedTemplates]) {
        const logicPath = join(SRC, name, 'logic', 'logic.ts');
        if (!existsSync(logicPath)) {
            continue;
        }
        it(name, () => {
            const found = readFileSync(logicPath, 'utf8').split('\n').filter(line => denied.test(line));
            expect(found, `${name}: take the time from the now and utcOffset arguments`).toEqual([]);
        });
    }
});

// Draft rendering

describe('template-engine render', () => {
    for (const name of templates) {
        const test = expectedFailures.has(name) ? it.fails : it;
        test(name, async () => {
            const templatePath = join(SRC, name);
            const template = await getTemplate(templatePath);
            const proc = new TemplateArchiveProcessor(template);

            // sample.json must be present and must round-trip through the
            // template's serializer. The serializer walks every nested
            // resource and validates each $class against the ModelManager,
            // so stale namespaces — including ones buried inside nested
            // objects — fail loud here rather than slipping through to
            // template-engine rendering with a generic error.
            const tmFqn = template.getTemplateModel().getFullyQualifiedName();
            const sampleJsonPath = join(templatePath, 'sample.json');
            expect(existsSync(sampleJsonPath), `${name}: sample.json is missing`).toBe(true);
            const data = JSON.parse(readFileSync(sampleJsonPath, 'utf8'));
            expect(data.$class, `${name}: sample.json $class does not match TemplateModel`).toBe(tmFqn);
            expect(
                () => template.getSerializer().fromJSON(data),
                `${name}: sample.json does not deserialize against the template model`,
            ).not.toThrow();

            const out = await proc.draft(data, 'markdown', {});
            expect(typeof out).toBe('string');
            expect(out.length).toBeGreaterThan(0);
        }, 30_000);
    }
});

// Stateful
describe.concurrent('template-engine init', () => {
    for (const { name, path: templatePath } of statefulLogicTemplates) {
        it(name, async () => {
            const template = await getTemplate(templatePath);
            const proc = new TemplateArchiveProcessor(template);
            const data = getData(templatePath, name);

            const response = await proc.init(data);

            expect(response).toBeDefined();
            expect(typeof response).toBe('object');
            expect(response.state).toBeDefined();
        }, 30_000);
    }
});

describe.concurrent('template-engine trigger', () => {
    for (const { name, path: templatePath } of logicTemplates) {
        it(name, async () => {
            const template = await getTemplate(templatePath);
            const proc = new TemplateArchiveProcessor(template);
            const data = getData(templatePath, name);
            const request = getRequest(templatePath);

            if (statefulLogicTemplateNames.has(name)) {
                // Stateful templates should only execute the stateful path.
                const { state } = await proc.init(data);
                const response = await proc.trigger(data, request, state);

                expect(response).toBeDefined();
                expect(response.result).toBeDefined();
                expect(response.state).toBeDefined();
                expect(Array.isArray(response.events)).toBe(true);
                return;
            }

            // Stateless templates should only execute the stateless path.
            const response = await proc.trigger(data, request);

            expect(response).toBeDefined();
            expect(response.result).toBeDefined();
            expect(response.state).toBeUndefined();
            // events may or may not be present
            if (response.events !== undefined) {
                expect(Array.isArray(response.events)).toBe(true);
            }
        }, 30_000);
    }
});
