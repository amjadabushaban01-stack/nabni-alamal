#!/usr/bin/env python3
"""Decrypt a HOPE site export locally into a new private directory."""

import argparse
import base64
import getpass
import json
import os
from pathlib import Path, PurePosixPath

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC


def open_backup(source, destination, phrase):
    with source.open('rb') as archive:
        header = archive.readline(1024)
        config = json.loads(header)
        if config.get('format') != 'hope-site-encrypted-v1' or config.get('iterations') != 600000:
            raise ValueError('Unsupported backup format.')
        salt, iv = bytes(config['salt']), bytes(config['iv'])
        if len(salt) != 16 or len(iv) != 12:
            raise ValueError('Invalid backup header.')
        ciphertext = archive.read(80_000_001)
        if len(ciphertext) > 80_000_000:
            raise ValueError('Backup exceeds maximum size.')

    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=600000)
    key = kdf.derive(phrase.encode('utf-8'))
    data = json.loads(AESGCM(key).decrypt(iv, ciphertext, header))
    if data.get('format') != 'hope-site-backup-v1':
        raise ValueError('Unexpected backup contents.')

    paths = []
    for file in data['files']:
        path = PurePosixPath(file['path'])
        if path.is_absolute() or not path.parts or '..' in path.parts or ':' in file['path'] or '\\' in file['path']:
            raise ValueError('Invalid storage path.')
        paths.append((path, file['content_base64']))

    os.umask(0o077)
    destination.mkdir(mode=0o700)
    with (destination / 'tables.json').open('x', encoding='utf-8') as output:
        json.dump({'created_at': data['created_at'], 'tables': data['tables']}, output, ensure_ascii=False)
    for path, encoded in paths:
        file = destination / 'hope-private' / path
        file.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        with file.open('xb') as output:
            output.write(base64.b64decode(encoded, validate=True))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('backup', type=Path)
    parser.add_argument('new_private_directory', type=Path)
    args = parser.parse_args()
    try:
        open_backup(args.backup, args.new_private_directory, getpass.getpass('Encryption phrase: '))
    except InvalidTag:
        parser.exit(1, 'Incorrect phrase or damaged archive. Nothing was extracted.\n')
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f'Could not open backup: {error}\n')
    print('Backup opened in the new private directory.')


if __name__ == '__main__':
    main()
