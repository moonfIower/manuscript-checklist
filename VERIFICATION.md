# 2.24.0 release verification

179 automated tests passed both in the development folder and after a clean offline dependency installation. The clean build matches main.js byte for byte. Release metadata, version alignment, supported runtime imports, embedded third-party license notices and private-file exclusions passed scripts/check-release.cjs.

The user confirmed the final manual acceptance checklist passed for the 2.23.0 feature implementation. Version 2.24.0 preserves that feature code and changes publication metadata/documentation. Supported baseline is desktop Obsidian 1.15.1+. macOS was tested; Windows/Linux have not been device-tested. Mobile is intentionally disabled pending testing.

Credit and license: Kimber Severance, MIT. Publishing is not performed by preparing these files. The source contains no data.json, dependencies, local installation script, backups or private development snapshots.
