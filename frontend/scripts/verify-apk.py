#!/usr/bin/env python3
"""Inspect a locally built APK. No upload, install, or key creation is performed."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import zipfile


def referenced_xml_paths(resource_table, resource_id):
    """Resolve every compiled configuration of the manifest's resource ID.

    Release resource shrinking may rename res/xml/data_extraction_rules.xml.
    Verify the referenced resource, rather than an unrelated file with a
    predictable source name, and reject unresolved or non-file variants.
    """
    if not re.fullmatch(r'0x[0-9a-fA-F]{8}', resource_id):
        raise ValueError('Invalid compiled XML resource ID')
    paths = set()
    lines = resource_table.splitlines()
    for index, line in enumerate(lines):
        entry = re.match(r'\s*resource (0x[0-9a-fA-F]{8})\b', line)
        if not entry or entry[1].lower() != resource_id.lower():
            continue
        value = re.fullmatch(r'\s*\(string(?:8|16)?\) "([^"]+)"\s*',
                             lines[index + 1] if index + 1 < len(lines) else '')
        if not value:
            raise ValueError('Manifest XML resource has an unresolved configuration')
        path = value[1]
        if not re.fullmatch(r'res/[A-Za-z0-9_./-]+\.xml', path) or '..' in path.split('/'):
            raise ValueError('Manifest XML resource has an unsafe packaged path')
        paths.add(path)
    if not paths:
        raise ValueError('Manifest XML resource was not found in the compiled table')
    return sorted(paths)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    parser.add_argument('--build-tools', required=True, type=Path)
    parser.add_argument('--debug', action='store_true', help='Explicitly inspect a test APK, not an installable release upgrade')
    args = parser.parse_args()
    apk = args.apk.resolve(strict=True)
    subprocess.run([str(args.build_tools / 'zipalign'), '-c', '4', str(apk)], check=True)
    certificate = subprocess.check_output([
        str(args.build_tools / 'apksigner'), 'verify', '--verbose', '--print-certs', str(apk)
    ], text=True)
    badging = subprocess.check_output([str(args.build_tools / 'aapt'), 'dump', 'badging', str(apk)], text=True)
    manifest = subprocess.check_output([
        str(args.build_tools / 'aapt'), 'dump', 'xmltree', str(apk), 'AndroidManifest.xml'
    ], text=True)
    for attribute in ('allowBackup', 'fullBackupContent', 'usesCleartextTraffic'):
        if not re.search(r'android:' + attribute + r'[^\n]*\(type 0x12\)0x0(?:\s|$)', manifest):
            raise SystemExit(f'Packaged Android manifest must explicitly disable {attribute}')
    extraction = re.search(r'android:dataExtractionRules[^\n]*=@(0x[0-9a-fA-F]{8})\b', manifest)
    if not extraction:
        raise SystemExit('Packaged Android manifest must reference explicit Android12+ backup rules')
    resource_table = subprocess.check_output([
        str(args.build_tools / 'aapt'), 'dump', '--values', 'resources', str(apk)
    ], text=True)
    try:
        rule_paths = referenced_xml_paths(resource_table, extraction[1])
    except ValueError as error:
        raise SystemExit(str(error)) from None
    for rule_path in rule_paths:
        backup_rules = subprocess.check_output([
            str(args.build_tools / 'aapt'), 'dump', 'xmltree', str(apk), rule_path
        ], text=True)
        domains = {'root', 'file', 'database', 'sharedpref', 'external'}
        if 'E: include ' in backup_rules:
            raise SystemExit('The APK must not include app data in cloud backup or device transfer')
        for section in ('cloud-backup', 'device-transfer'):
            if 'E: ' + section + ' ' not in backup_rules:
                raise SystemExit(f'Missing {section} backup exclusions')
            block = backup_rules.split('E: ' + section + ' ', 1)[1]
            if section == 'cloud-backup':
                block = block.split('E: device-transfer ', 1)[0]
            if set(re.findall(r'A: domain="([^"]+)"', block)) != domains or len(re.findall(r'A: path="\."', block)) != len(domains):
                raise SystemExit(f'Incomplete compiled {section} backup exclusions')
    package = re.search(r"package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'", badging)
    expected_app_id = 'com.kwizbox.app.debug' if args.debug else 'com.kwizbox.app'
    if not package or package[1] != expected_app_id:
        raise SystemExit(f'APK application ID does not match {expected_app_id}')
    if "sdkVersion:'24'" not in badging or "targetSdkVersion:'36'" not in badging:
        raise SystemExit('APK does not match the reviewed SDK 24/36 baseline')
    digest = re.search(r'Signer #1 certificate SHA-256 digest: ([a-fA-F0-9]+)', certificate)
    if not digest or 'Number of signers: 1' not in certificate:
        raise SystemExit('Expected one valid APK signer')
    if not args.debug:
        if re.search(r'certificate DN:.*CN=Android Debug(?:,|$)', certificate, re.IGNORECASE):
            raise SystemExit('An Android debug certificate cannot be accepted as a release identity')
        expected = os.environ.get('KWIZBOX_EXPECTED_CERT_SHA256', '').replace(':', '').lower()
        if not re.fullmatch(r'[a-f0-9]{64}', expected) or digest[1].lower() != expected:
            raise SystemExit('APK signer does not match the reviewed release certificate')
        if 'application-debuggable' in badging:
            raise SystemExit('A release APK must not be debuggable')
        requested = os.environ.get('KWIZBOX_VERSION_CODE', '')
        previous = os.environ.get('KWIZBOX_PREVIOUS_VERSION_CODE', '')
        if not requested.isdecimal() or not previous.isdecimal() or int(package[2]) != int(requested) or int(requested) <= int(previous):
            raise SystemExit('Release versionCode must match the reviewed version and exceed its predecessor')
        if package[3] != os.environ.get('KWIZBOX_VERSION_NAME'):
            raise SystemExit('APK versionName does not match the intended release')
    with zipfile.ZipFile(apk) as archive:
        config = json.loads(archive.read('assets/capacitor.config.json'))
        server = config.get('server', {})
        if config.get('appId') != 'com.kwizbox.app' or config.get('webDir') != 'dist':
            raise SystemExit('Packaged Capacitor identity/assets mismatch')
        if config.get('loggingBehavior') != 'none' or config.get('android', {}).get('loggingBehavior', 'none') != 'none':
            raise SystemExit('Packaged bridge logging must remain disabled')
        if server != {'hostname': 'localhost', 'androidScheme': 'https', 'cleartext': False}:
            raise SystemExit('Packaged Capacitor server configuration is unsafe or unexpected')
        for plugin in ('CapacitorHttp', 'CapacitorCookies'):
            if config.get('plugins', {}).get(plugin, {}).get('enabled') is not False:
                raise SystemExit('Automatic native HTTP/cookie patching must stay disabled')
        index = archive.read('assets/public/index.html').decode('utf8')
        metadata = json.loads(archive.read('assets/public/kwizbox-build.json'))
        if metadata != {'schemaVersion': 1, 'platform': 'android', 'apiOrigin': 'https://kwizbox-gh.fly.dev', 'serviceWorker': False}:
            raise SystemExit('APK contains the wrong web-build mode or API origin')
        if 'Content-Security-Policy' not in index:
            raise SystemExit('Packaged Android index must contain its security policy')
        assets = re.findall(r'(?:src|href)="(/assets/[^"?#]+)', index)
        if not assets or any('assets/public' + item not in archive.namelist() for item in assets):
            raise SystemExit('APK is missing referenced bundled application assets')
        if any(name.endswith('.map') for name in archive.namelist()):
            raise SystemExit('Do not ship JavaScript source maps in this APK')
    print(json.dumps({
        'apk': str(apk), 'mode': 'debug-test-only' if args.debug else 'release-identity-verified',
        'applicationId': package[1], 'versionCode': int(package[2]), 'versionName': package[3],
        'certificateSha256': digest[1].lower(), 'apkSha256': hashlib.sha256(apk.read_bytes()).hexdigest(),
        'note': 'Package/signature checks do not establish device acceptance or backend deployment.'
    }, indent=2))


if __name__ == '__main__':
    main()
