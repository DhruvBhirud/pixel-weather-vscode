"""Package the extension into a .vsix without Node/vsce.

A .vsix is an OPC zip: [Content_Types].xml + extension.vsixmanifest + the
extension files under extension/. Run:  python tools/build_vsix.py
"""

import json
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
INCLUDE = [
    "package.json",
    "extension.js",
    "README.md",
    "CHANGELOG.md",
    "LICENSE.txt",
    "media/shared.js",
    "media/astro.js",
    "media/scene.js",
    "media/companions.js",
    "media/mascots.js",
    "media/mascots/ai.js",
    "media/mascots/memes.js",
    "media/mascots/anime/demonslayer.js",
    "media/mascots/anime/onepiece.js",
    "media/accessories.js",
    "media/battle.js",
    "media/audio.js",
    "media/scene.css",
    "media/fonts/TiroDevanagariHindi-subset.woff2",
    "media/fonts/TiroDevanagariMarathi-subset.woff2",
    "media/fonts/TiroDevanagariSanskrit-subset.woff2",
    "media/fonts/OFL.txt",
    "media/activity.svg",
    "media/icon.png",
]
TYPES = {
    ".json": "application/json",
    ".js": "application/javascript",
    ".css": "text/css",
    ".md": "text/markdown",
    ".txt": "text/plain",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
    ".vsixmanifest": "text/xml",
}


def manifest(pkg):
    kinds = ",".join(pkg.get("extensionKind", ["workspace"]))
    return f"""<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="{escape(pkg['name'])}" Version="{escape(pkg['version'])}" Publisher="{escape(pkg['publisher'])}" />
    <DisplayName>{escape(pkg['displayName'])}</DisplayName>
    <Description xml:space="preserve">{escape(pkg['description'])}</Description>
    <Tags>{escape(",".join(pkg.get("keywords", [])))}</Tags>
    <Categories>{escape(",".join(pkg.get("categories", [])))}</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="{escape(pkg['engines']['vscode'])}" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="{escape(kinds)}" />
      <Property Id="Microsoft.VisualStudio.Code.LocalizedLanguages" Value="" />
      <Property Id="Microsoft.VisualStudio.Services.GitHubFlavoredMarkdown" Value="true" />
      <Property Id="Microsoft.VisualStudio.Services.Content.Pricing" Value="Free" />
    </Properties>
    <License>extension/LICENSE.txt</License>
    <Icon>extension/media/icon.png</Icon>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Changelog" Path="extension/CHANGELOG.md" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE.txt" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/media/icon.png" Addressable="true" />
  </Assets>
</PackageManifest>
"""


def content_types():
    defaults = "".join(
        f'<Default Extension="{ext}" ContentType="{ct}"/>' for ext, ct in TYPES.items()
    )
    return (
        '<?xml version="1.0" encoding="utf-8"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        f"{defaults}</Types>"
    )


def main():
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    out = ROOT / f"{pkg['name']}-{pkg['version']}.vsix"
    missing = [p for p in INCLUDE if not (ROOT / p).exists()]
    if missing:
        raise SystemExit(f"missing files: {missing}")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types())
        z.writestr("extension.vsixmanifest", manifest(pkg))
        for rel in INCLUDE:
            z.write(ROOT / rel, f"extension/{rel}")
    print(f"built {out}")


if __name__ == "__main__":
    main()
