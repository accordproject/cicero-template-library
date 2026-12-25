/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

'use strict';

const AdmZip = require('adm-zip');
const semver = require('semver');

class ArchiveMetadataError extends Error {
    constructor(archivePath, reason) {
        super(`Archive metadata validation failed for ${archivePath}: ${reason}`);
        this.name = 'ArchiveMetadataError';
    }
}

/**
 * Verifies that a template archive declares the same Cicero version range
 * as the corresponding template library index entry.
 *
 * @param {string} archivePath - path to the template archive
 * @param {string} expectedCiceroVersion - Cicero range intended for the index
 * @throws {ArchiveMetadataError} if the archive cannot be validated
 */
function validateArchiveMetadata(archivePath, expectedCiceroVersion) {
    if (
        typeof expectedCiceroVersion !== 'string' ||
        !expectedCiceroVersion.trim() ||
        !semver.validRange(expectedCiceroVersion)
    ) {
        throw new ArchiveMetadataError(
            archivePath,
            `invalid index Cicero version range: ${JSON.stringify(expectedCiceroVersion)}`
        );
    }

    let archive;

    try {
        archive = new AdmZip(archivePath);
    } catch (err) {
        throw new ArchiveMetadataError(
            archivePath,
            `unable to read archive: ${err.message}`
        );
    }

    let manifest;

    try {
        const entry = archive.getEntry('package.json');

        if (!entry || entry.isDirectory) {
            throw new ArchiveMetadataError(
                archivePath,
                'missing root package.json'
            );
        }

        manifest = JSON.parse(archive.readAsText(entry));
    } catch (err) {
        if (err instanceof ArchiveMetadataError) {
            throw err;
        }

        throw new ArchiveMetadataError(
            archivePath,
            `unable to read package.json: ${err.message}`
        );
    }

    const actualCiceroVersion = manifest?.accordproject?.cicero;

    if (
        typeof actualCiceroVersion !== 'string' ||
        !actualCiceroVersion.trim() ||
        !semver.validRange(actualCiceroVersion)
    ) {
        throw new ArchiveMetadataError(
            archivePath,
            'missing or invalid accordproject.cicero in package.json'
        );
    }

    if (actualCiceroVersion !== expectedCiceroVersion) {
        throw new ArchiveMetadataError(
            archivePath,
            `expected Cicero version range ${JSON.stringify(expectedCiceroVersion)}, ` +
            `but archive declares ${JSON.stringify(actualCiceroVersion)}. ` +
            'Ensure the archive and template metadata agree before publishing the index.'
        );
    }
}

module.exports = {
    ArchiveMetadataError,
    validateArchiveMetadata,
};
