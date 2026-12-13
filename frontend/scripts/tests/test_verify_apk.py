"""Check binding to the manifest resource, including optimized release names."""
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('verify_apk', Path(__file__).resolve().parents[1] / 'verify-apk.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class CompiledBackupResourceTests(unittest.TestCase):
    def test_uses_referenced_id_instead_of_source_filename_decoy(self):
        table = '''
        resource 0x7f100000 com.kwizbox.app:xml/decoy: t=0x03
          (string8) "res/xml/data_extraction_rules.xml"
        resource 0x7f100001 com.kwizbox.app:xml/data_extraction_rules: t=0x03
          (string8) "res/4j.xml"
        '''
        self.assertEqual(['res/4j.xml'], module.referenced_xml_paths(table, '0x7f100001'))

    def test_every_resource_configuration_requires_inspection(self):
        table = '''
        resource 0x7f100001 com.kwizbox.app:xml/data_extraction_rules: t=0x03
          (string8) "res/4j.xml"
        resource 0x7f100001 com.kwizbox.app:xml/data_extraction_rules: t=0x03
          (string16) "res/9a.xml"
        '''
        self.assertEqual(['res/4j.xml', 'res/9a.xml'], module.referenced_xml_paths(table, '0x7f100001'))

    def test_a_spec_without_a_packaged_value_is_rejected(self):
        table = 'spec resource 0x7f100001 com.kwizbox.app:xml/data_extraction_rules: flags=0'
        with self.assertRaises(ValueError):
            module.referenced_xml_paths(table, '0x7f100001')

    def test_an_unresolved_alternative_configuration_is_rejected(self):
        table = '''
        resource 0x7f100001 com.kwizbox.app:xml/data_extraction_rules: t=0x03
          (string8) "res/4j.xml"
        resource 0x7f100001 com.kwizbox.app:xml/data_extraction_rules: t=0x01
          (reference) 0x7f100002
        '''
        with self.assertRaises(ValueError):
            module.referenced_xml_paths(table, '0x7f100001')

    def test_unsafe_paths_and_non_xml_values_are_rejected(self):
        for path in ['res/../AndroidManifest.xml', 'assets/rules.xml', 'res/rules.txt']:
            with self.subTest(path=path), self.assertRaises(ValueError):
                module.referenced_xml_paths(
                    f'resource 0x7f100001 com.kwizbox.app:xml/rules: t=0x03\n  (string8) "{path}"',
                    '0x7f100001')


if __name__ == '__main__':
    unittest.main()
