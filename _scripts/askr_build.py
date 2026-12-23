"""Facts and file helpers that the Askr build scripts must share.

This module owns the checkout location, the pinned third-party releases, where
each bundled license notice comes from, and the small file helpers that every
script used to define for itself. It runs no build step of its own.

The scripts run as `python3 _scripts/<name>.py`, so Python puts `_scripts/` on
the import path and they import this module by name.
"""

from __future__ import annotations

import base64
import hashlib
import mimetypes
import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import NamedTuple


ROOT = Path(__file__).resolve().parents[1]
"""The Askr checkout that contains these scripts."""

EXTENSION = ROOT / "_extensions/askr"
EXTENSION_METADATA = EXTENSION / "_extension.yml"

SLIDES_PACKAGE = ROOT / "packages/askr-slides"
"""The npm package `askr-slides`; its `dist/` is built, never committed."""

JSDELIVR_NPM = "https://cdn.jsdelivr.net/npm/"
"""The CDN prefix a sandboxed artifact viewer allows for scripts, styles and fonts."""

# The slide runtime is these fragments, in this order: each is markup, styles and
# one script. The HTML starter pastes them into a page; the npm package `askr-slides`
# concatenates them into `askr-slides.js`. `slides-theme-init.html` runs in the head.
SLIDE_FRAGMENTS = (
    "slides-controls.html",
    "slides-chrome.html",
    "slides-motion.html",
    "slides-timeline.html",
    "slides-contents.html",
    "slides-help.html",
    "slides-laser.html",
    "slides-hints.html",
    "slides-print.html",
    "slides-presenter.html",
)
THEME_INIT_FRAGMENT = "slides-theme-init.html"


def askr_version() -> str:
    """Return the Askr release written in `_extensions/askr/_extension.yml`."""
    for line in EXTENSION_METADATA.read_text(encoding="utf-8").splitlines():
        if match := re.fullmatch(r"version:\s*[\"']?(\d+\.\d+\.\d+)[\"']?\s*", line):
            return match.group(1)
    raise SystemExit(f"{EXTENSION_METADATA}: no top-level version")


# Pinned third-party releases. Each version is written only here; the offline
# slide downloads embed files from exactly these releases.
MATHJAX_VERSION = "4.0.0"
NEWCM_VERSION = "4.0.0"  # MathJax's New Computer Modern (NewCM) font package
REVEAL_VERSION = "5.1.0"
PLOTLY_VERSION = "3.1.0"
QUARTO_VERSION = "1.11.9"  # Named in the license notices; older Quarto is rejected.

PLOTLY_BASIC_SCRIPT = f"plotly-basic-{PLOTLY_VERSION}.min.js"
"""The Plotly.js basic bundle the 2Q1C example keeps in its assets folder."""


@dataclass(frozen=True)
class NpmPackage:
    """One npm release that the slide tools take files from, pinned by integrity."""

    name: str
    version: str
    archive: str  # File name `npm pack` writes for this release.
    integrity: str  # npm's SHA-512 integrity string for the archive.
    license_id: str  # License the package.json must declare.
    license_notice: str  # Staged license notice file name.

    @property
    def spec(self) -> str:
        """The `name@version` form npm and the manifests use."""
        return f"{self.name}@{self.version}"


NPM_PACKAGES = {
    "mathjax": NpmPackage(
        name="mathjax",
        version=MATHJAX_VERSION,
        archive=f"mathjax-{MATHJAX_VERSION}.tgz",
        integrity="sha512-ThMPHiPl9ibZBInAmfoTCNq9MgCdH7ChIQ9YhKFc325noJ4DMzy9/Q14qdcuPzVJjEmC3kyXhwnERZWX3hbWzQ==",
        license_id="Apache-2.0",
        license_notice="mathjax-apache-2.0.txt",
    ),
    "newcm": NpmPackage(
        name="@mathjax/mathjax-newcm-font",
        version=NEWCM_VERSION,
        archive=f"mathjax-mathjax-newcm-font-{NEWCM_VERSION}.tgz",
        integrity="sha512-kpsJgIF4FpWiwIkFgOPmWwy5GXfL25spmJJNg27HQxPddmEL8Blx0jn2BuU/nlwjM/9SnYpEfDrWiAMgLPlB8Q==",
        license_id="Apache-2.0",
        license_notice="newcm-apache-2.0.txt",
    ),
    "reveal": NpmPackage(
        name="reveal.js",
        version=REVEAL_VERSION,
        archive=f"reveal.js-{REVEAL_VERSION}.tgz",
        integrity="sha512-KDt7m0+xwKV6nAZt4CNPVFBf42sTKRQapg0bGGKB5PKO5XvChnMfwlZkybydHiQJ7p5+6LbHKRGrhXODdoNIaA==",
        license_id="MIT",
        license_notice="reveal-mit.txt",
    ),
}


class PinnedAsset(NamedTuple):
    """One file the single-file slide export embeds, read from an npm archive."""

    package: str  # Key in NPM_PACKAGES.
    member: str  # Path inside the archive's `package/` folder.
    sha256: str


# Every range file of the NewCM package, by file name without extension. The
# slide exports embed all of them: MathJax loads a range only when a formula
# needs it, and an export cannot know which ranges a viewer's formulas will
# reach, so it carries every one.
NEWCM_FONT_SHA256 = {
    "mjx-ncm-ab": "23503d988a71210f9f8f3712bebab9de3ea41529eded8c0e9d927bca241409e8",
    "mjx-ncm-abi": "ab618ac77e5131a73089ec6bd8a457a257fcc3f16b6b490fba08fc0e45fbd7ef",
    "mjx-ncm-ai": "988e8138c4e208b00f3333bdcd45a5fb9149a670cbce3609c208c2874e99e725",
    "mjx-ncm-ar": "8674d6def58d6312525bc878f5483ec8862eb7a0b81425e74ed3a506e7dadd3e",
    "mjx-ncm-arl": "4e7e4a07d10f0864e0fd78ec187b5833c2c4c7c1959d8c56ddd222a5c931a3bf",
    "mjx-ncm-b": "13ef1ee194fb2481914baf0e3e6fccac4e5e40fcb6e024808d28e289833232ac",
    "mjx-ncm-be": "0c755ea083e396f5d8980478d8827838af0deeb6913f2e758c0c7dd0d104011d",
    "mjx-ncm-bi": "45ccafa759bc0f3b18b535bf255697ffd7feaa033411913c8cb17dc709dcd0ca",
    "mjx-ncm-br": "b8a880952eeeef2a2652f50dc8630fc364c7381f4f85b6eb0d1aa11f9e4b1f2a",
    "mjx-ncm-brd": "a6584ad9499e6e36d4ce2bf42ed8fabeb00f4d5144b23cef1d9237a1f429def2",
    "mjx-ncm-brk": "fe3268dc6d731e2d25a4ecb09fa877e35e8624fe154bea14354a26b3866511e1",
    "mjx-ncm-c": "31cd619b06759ea878b498d0fa0e4340f64d2293d5e7f7dc6a8e37d1a0696449",
    "mjx-ncm-cb": "871e82607c35d207b80445b1bd7d513e24b58c3dc232c28497ea7dc3ed6efad1",
    "mjx-ncm-ch": "dd5a1885ce9144515a3bc926db5572dafc38bdfad89054e9ab075b4a8cf4fa9b",
    "mjx-ncm-chb": "6ce465433f451e5f4153863b13c98d2d25ee4828b4e9a58cded560de1fe737cf",
    "mjx-ncm-chbi": "eec361d6a31a07abf301bf08f5e5b64aa41adc13875adc11e088b48ba78376ea",
    "mjx-ncm-chi": "92b122e11e623ddc0d13374e86fa4ab5c86a6dc55a96682b8c047570255b572d",
    "mjx-ncm-cy": "edf2f18ca72af1b3c0adb583a3051d0d69814bdda94cc73ac205bfd0c9e3cef3",
    "mjx-ncm-cyb": "8729533e2f67c3eec1de6c621838f2ce6c328d15684605cb7615c2eb482a3027",
    "mjx-ncm-cybi": "fa92c99e8f0c9c9e6a8c75e67a2a603bcf753c15077187b3ce5d7ac51ee2d758",
    "mjx-ncm-cyi": "4018e0686de9f8244ca41c136af074a97bef056953c0be9b2eeae281ecd5f2d7",
    "mjx-ncm-cyss": "88f5b0a10033f6d203bc02e9585c247c328e78afa5d51fc47c27e1b1dca78cc1",
    "mjx-ncm-cyssb": "7b8e58f4298a59b6aed2a023268301c905454d3948c2d907d4e2f6e3f95a3a1e",
    "mjx-ncm-cyssbi": "2e1facff7ad69f73c53931aaee1c4cecdd04c802611c4a0147c104c8102cf56b",
    "mjx-ncm-cyssi": "a5175a179161b0d5113432212cf29f1c4d5ec98dc26644153adea8c7341c10f7",
    "mjx-ncm-ds": "33e45197443dd2f1634f0001b9c2b259ac9baab216c215d044761ca5f9d5300a",
    "mjx-ncm-dv": "d683fe704d8ff39e3c31a1d26018b0131df0198f72b5ddec75b7c9ba76c30310",
    "mjx-ncm-em": "40d86d176f0e5667b3129b2c6f6dd669b9f2e2f8ab0c464fdf9fa693aa5ae408",
    "mjx-ncm-f": "351c04729fe810eb15cf94bcea74c223581d1d3a32543203e9a771a8ced1a474",
    "mjx-ncm-fb": "37b1c72acfa556328c12a4e167bcd4cdc30b10724ab56deb14ef4d041cfbaf0c",
    "mjx-ncm-gk": "acdddaf6f908ef48fb552094aaedf134c068df18ea464e8e7e63d7e587a55c41",
    "mjx-ncm-gkb": "78fef6e66393c136dd79fd0de84efd856d202761784cfeb70b152b1e3d81737b",
    "mjx-ncm-gkbi": "ee08ca223300f8bb34ec9848215b1a25815df3d501376c1110b801c0c953ac01",
    "mjx-ncm-gki": "aafbd9fdfe43815c015bd4aa808799f3d1ffe7620cc742af83e18f9bec2fe452",
    "mjx-ncm-gkss": "e16f520858391070829931a4601bbafc8914b9b48dfd126acfd7536bb4fadcf3",
    "mjx-ncm-gkssb": "b3faf3c1185c187d5b4a8b00f68dadc5e7572b80da6c2cb3eae85291da584a73",
    "mjx-ncm-gkssbi": "09405ef3055a0fadb8afea603ee8826b87ed8bd3139f16c7515f25d2d67edbdd",
    "mjx-ncm-gkssi": "6596352c2f95af79325208b79d6d52328f567c9896f329bae1bec96b67c38eaa",
    "mjx-ncm-he": "b20ed7d8e9a2adfa94898c786dec2ef308130313c2f1faa99c1d58c81b9d2ac5",
    "mjx-ncm-heb": "7dafd7f2e680c4742cc284ba956b4a0bba643cdffbb9801da49ce473260fe97e",
    "mjx-ncm-hebi": "d74e0d64aebf354fabff520653c53cc20c3499ea75eb2efb8196d53a5caa689a",
    "mjx-ncm-hei": "4bd024fb59dbf93b84ca1a1ca1af01ad22448b33d58ed71e8d26a0d83517fd00",
    "mjx-ncm-i": "4c91fab927c7e571500644d3df21b19dab34805b3f272c32b76cc7c8bef35db5",
    "mjx-ncm-lb": "d7c7c5bff4c439db82bdab3c7d96c2bff31a67bddf79b3f97b2e47cfe86b3140",
    "mjx-ncm-li": "ef4640f8cc8971ac3addc029c2c685db81f099f81d6ef4f2383f202a6085af29",
    "mjx-ncm-lib": "5f3d813c824d4ced5d7006228289cf0cd5b8e007518f3a812b6982c9f626c8e1",
    "mjx-ncm-lo": "06c120b75bd77b0fbd3ed526c04311a8886f14de7d076e1cfe8ef4d1fe494118",
    "mjx-ncm-lr": "7d622dccbdab7cf35aacbdb471e13734739a1b85068102fa36f46b684fdca2e4",
    "mjx-ncm-lt": "4e5d5cf526016a77fc739430db382a42faad12ed09232ddd69d104a46bf194f5",
    "mjx-ncm-m": "4ed6a17c32199e314d0ac833ad01a7878855032eae8567e60cf739bafe9f3acc",
    "mjx-ncm-mar": "08595a1a65dbedd91657c2188dcd64fc7b9e689973a41ddc6b7304b16562127b",
    "mjx-ncm-mi": "3f358775a99f8f3be0a5c5fa3950c198d3fa43caa1fd8d432e7cd2853d1a36c2",
    "mjx-ncm-ml": "5b20280d35010ee7a733be0bfdbcb665f29b7d840a4313ad21cb577aafa1450a",
    "mjx-ncm-mm": "5c157ed83d3cea1527ddaaf78ffa486b079cce588d942929a2cdd177dcac8587",
    "mjx-ncm-msh": "ca02b23030e417d5c0cef03f73d5139ddaf67dd11a5593abbdf464941b268d20",
    "mjx-ncm-mx": "d03e7a6b56802a3bf08e292d088e6105ef8f8893ca405e67e628fd3cdad55605",
    "mjx-ncm-n": "d0024b2948cdfc34b1693283459791d50e0769ff81a47f082db5bc6737e267ad",
    "mjx-ncm-ob": "d09ec10526a2124f42c4ad5d199ee6ba65e9ba98c1a257072f8a93d806cbdc49",
    "mjx-ncm-os": "3852a2f36709b4b166fd7017a10015db6a436832d88b8a86e2821b259e590536",
    "mjx-ncm-ph": "126b1b9c5bcada9a1c30e443e270cdede8cecf5792068ad226bec2b5bd1ee005",
    "mjx-ncm-phb": "90cbd5ec0b87295c994ac229f7257b08b5f4a5dbdc09120b0cc269120bbad42c",
    "mjx-ncm-phbi": "056b595598cd3741ed5c1f591d0e57eaeee4ba602e8c67bc275a3bf23b0ba831",
    "mjx-ncm-phi": "0261ee0cabb3cd051ffbdbdc7bdac0282b594757098d534f02d04abaa0c078ba",
    "mjx-ncm-phss": "78f30aba5e84924019d8e40b42ca2aab145070027ce44e452ed191c163af562a",
    "mjx-ncm-phssb": "d809be6be9ccd908063a1269e22261baeb2272a8652c36b73569e7010bcfdc58",
    "mjx-ncm-phssbi": "9a21e89154e4810716918e1375cfe7f8d0effaecf301ef5e45f57172f1e2453a",
    "mjx-ncm-phssi": "5612565cc6eb9cac64a3625f35e721200f7fd18875866859ff5f31c0a9f09514",
    "mjx-ncm-pu": "ed0b6bc4d3199150a2dc6a914fb4cf1420cae4e53e48c3b24d95c6aeb87dba18",
    "mjx-ncm-pub": "7afd439afd4cf0993e243b80a76a35461911421d2e40282a2603d8ab3cfdc51c",
    "mjx-ncm-pubi": "ee19ea697444f3289effaa24bfbb0b38aaa0d16f1aebdac4812fb320ab5d613a",
    "mjx-ncm-pui": "43b7eb56814ca80e63e9bbef3046095e0e4648cfbe04e798db028b2dbfac8c65",
    "mjx-ncm-rb": "5acc8b63131039db97d31ad211ddc23586f9596e37ddad44c2f2d354957221a0",
    "mjx-ncm-s": "a6ce7b72e236f524497e35c8350fe5938baebb2a9879545bc3bfba82e4d841e3",
    "mjx-ncm-s3": "c1b39eb7e9845caeebf13745f4f185a48d11110016bba4f4f8529dafa51d1b1e",
    "mjx-ncm-s4": "cf8d6a85fbcc63649adc6ad9f1bb0dc2f44bcb95240f8ba5fa61ec5c0d8bad07",
    "mjx-ncm-s5": "00a3fb74bec52ae36f6a3227b27955dd70dd5c21c16b9584374f40650839d657",
    "mjx-ncm-s6": "7161a49bdc0f7a91bff174d8355912b3d93d368534988d41e5fdd30c31b4c4f5",
    "mjx-ncm-s7": "be3e03d888a5a2966e584edf7ad3bfcf0ab4c3fe7e480bfcd6e89a3979b51900",
    "mjx-ncm-sb": "0728c49d316e1cc347224633bb32afb38cc955d03f4e79bbd51d4e8cf02de254",
    "mjx-ncm-sh": "6f245bd315e73d75b9ef0eb9bb1d941c813d5ebb7008060d0366c63306e3091e",
    "mjx-ncm-shb": "aae09f810882520ed21a438569888ca475d753927670033f1b7be16075501598",
    "mjx-ncm-shbi": "0e5c307d49549ccb59249eee23cc797e4baaf7e842dde34af230a3cfaea2e885",
    "mjx-ncm-shi": "19f6840f6b4b730459adf083c10ce2705382d6a80a828eb9a4e109b57c9453ce",
    "mjx-ncm-so": "025c356fb484f54a2cfa191d99999876fc6989911e953ba9c122470b9eea1c78",
    "mjx-ncm-ss": "6539658ab3f85c769ff024b20e0fff00ce6b835534c46d32703e9b8f267a2413",
    "mjx-ncm-ssb": "dc948e3bff87f944df158793c0f00c7d2882a61ec29ad57ffa5a84db69af45ef",
    "mjx-ncm-ssbi": "050acbb8cdcae95b8e6336c694254e2d706f7e60949fd050e18de881ee6b59e3",
    "mjx-ncm-ssbix": "eb05157614494ecb700dfe81c41e8b25e422121f027ca542af5f20924756be19",
    "mjx-ncm-ssbx": "95fff1d00ae0216bfd61737c4e96555840d886c6c3d7ca0d4bf7dc16ffef10e1",
    "mjx-ncm-ssi": "e98ccb3de0c399baf295325984ae2969521a2241bc27e0d7558815aa3d00d787",
    "mjx-ncm-ssix": "52c40b3fda6f34aad7e9a11b6a82948aacc8b60d80286f4e3b88e00cd0b829d4",
    "mjx-ncm-sslb": "bdc5c8054e75000fd2835b5a5670be38d5267fa8028e83b6328e6d4478eaa21e",
    "mjx-ncm-ssli": "8892dbba63c5b049f84259aa999b09f79398a2e05a7217280d6e95bc80bc04c2",
    "mjx-ncm-sslib": "bc0b35a10ac20969968a44bedd57e581ce35ee3376e9dc14869f6aa118dd688f",
    "mjx-ncm-sslr": "5538a39f9d7723e351240f1177e1b86d16d0376ad1dd086936c46b2fa3e1a9e2",
    "mjx-ncm-ssx": "de3a2793d56c0840f934b2cd495152ebe4531e5959302ddf915a7902e80ab614",
    "mjx-ncm-sy": "8550ed937c2b879ede089668fe3bea050c650aa7547d5b063810a5644c9c7ca0",
    "mjx-ncm-syb": "d2696c81c288ec042f236ef472454fab960e574a2a66ec1adf5021be2df45765",
    "mjx-ncm-sybi": "647c527e3b52c3b9f319cdfacaf4a998eba696f3cbf244e5f95589aba40561e3",
    "mjx-ncm-syi": "a8df51bb9b8da039f03b9029e1a2cd34b4ed16372e2b65b04da56cf57a8ce87c",
    "mjx-ncm-u": "cb8ab8d1a46092b8e818d09cfd612e8edb010aa16b4c52553d9099c92f1cf457",
    "mjx-ncm-ue": "1e4ba2e3f72b676e3f6ca4304d2434155070a4af62aea2ef5a5fc708a1ac0847",
    "mjx-ncm-v": "bda6cc6b5a6f517974f4172951259dfc6f893f20889e80e97956fc3879f549f0",
    "mjx-ncm-vx": "1e274b11e400b8f16c010e5fec9bce4b6e53cbfc9f5ec6325148c848c4b5ece4",
    "mjx-ncm-zero": "bffb401878772d813b9da4cdfdead61436d87175a32baada00bfa7455d1b9961",
}

NEWCM_DYNAMIC_SHA256 = {
    "PUA": "faeeb94bcfc5cf4c6a15568ef9bce2ba55fbd60b00ade76c100e439e2b39dfc6",
    "accents-b-i": "81ae817fe6dc5da1dd4f4d2f3ba7669ac1d58c3e6f06374b84d3e238873287b2",
    "accents": "74cec63adf385dd3c985047af47283a760b076cdaf163fa3f0c68291c3a7de06",
    "arabic": "fc4cb124ef82594db782ca227d6b97ae7691514ac82efb1b8b67f950963f0285",
    "arrows": "d9bfe607be458d1676f200ce0d56567468a2d24409de6ed1846e4e6284404f5b",
    "braille-d": "ed2e1a3e81a51c4da908c04c0a4ac6cfd2597f3ea10c4bb128dad12f73ba783e",
    "braille": "f871346efc413d43f14d7e129adcee9c51d9506a377ea6e140ba09e09dfc79b6",
    "calligraphic": "e3fd30e7c0790a206c04034c311068ccc3676ef2827bf7a3558e1e3b9d5d1faf",
    "cherokee": "74a92e133c362d42d2d9c2a9c4ff9d99b18bc63d4bcbe4b1adaad2d712eb4509",
    "cyrillic-ss": "e265e264d9fab0b2bb19069378fef47b948319879b2e60f1f6907d0174be982e",
    "cyrillic": "c92285cf373060e09ed4cd57a05cde6c38f51572359223a42bed387dac7fbb0b",
    "devanagari": "de19b77c41530d8fadda465db91b979f24281c2fac2ded9a178c33e60c645b2c",
    "double-struck": "967a71c5a28c5f54e03f6f62f28c598ab0981b2b70b42decd8d54429e762c7cf",
    "fraktur": "a68b67725b09cdb805e215e53bab0175c90c130ecde97bb4e6368955e673e6a5",
    "greek-ss": "48438e243787933d1c96fd394b2dbc67ac4181fd0b5c1e69601cd33390333839",
    "greek": "e4de8cf88a4b6a46e4d2a23e3c02dd20bae754455edf9d1cbdcf8478dcba83e3",
    "hebrew": "c78b5568be49f01daa506a8f6e18d56ffc72a46ae917518c73356501bc945196",
    "latin-b": "677e2442e55f1809c86ed0d8dd2ef7a5dd21d98f9b69499c108f22ed737be5e3",
    "latin-bi": "f1d81b45c1203bef4dc079642874ba007c2759ece16557b43b381c69283ed298",
    "latin-i": "d69a0aa5cbc52884cd49acdba537fc19519c52ec1cd74440efedf5b26ceca7da",
    "latin": "c6fb09a835ad4f75832ea5f71cd6f04bf297043ff84fcb8d754d4f39b541cf3a",
    "marrows": "2b3debf0248576cf186cd6a661b86c382b417f27723a9796ba520e85747260b2",
    "math": "b0ecd3f212b526d083e039732495388fe3338bfff5ef3c4bbeb936e0f8cd3202",
    "monospace-ex": "c5e669284461292e33e57efb0c39c6c99ec3652751ee7332e3a83b6bbea7c391",
    "monospace-l": "50f3e52dac3b9a3ff56d6e7580a7698d9bb147adbfce765bae2c49da0c52613b",
    "monospace": "844b13fb200d74a05d6223476c10bcd8ab8b820a7b86cdd72d36ac5ce05b2100",
    "mshapes": "7d967474501cde4fc3fb9d73b2382e4239e9b6f48d88713cd1e6a376c50b2856",
    "phonetics-ss": "c97c4eb8581ed64b309fa75fad141243db10b13b1ae300b4c9ff0c103b2d8b4a",
    "phonetics": "55369f1d856848bbeeb3cbe07613de271b0e74470a3bb6c6e048b57195117821",
    "sans-serif-b": "0a82fbd7eacd30ebf9bfe1223a0ceac0fc6b5a2cce44de6293d2e4768b38fb6e",
    "sans-serif-bi": "929604727ee58c7c235bb22d02360e032aa3d67130e2d8bbe34fe23017b5c48f",
    "sans-serif-ex": "6c3a2a815e99ee61b08a7b663dfa964578a941fa3483c8fe6c90df857da23fc0",
    "sans-serif-i": "ecb0793591a8152877ac5f17a2d2f7160818146b1a9822fe2fa8591e9848b30a",
    "sans-serif-r": "ec5a44f5e83fcb7e74d814578102e01bc5c08c05b9b2f3769212e1e4176734f4",
    "sans-serif": "06632edfc5bd2d36567cfc95a3f1b013c20aeb8bef55bce4a56358a163609573",
    "script": "2156b2bc94ec9f36483a38745c6e69c8216c82ff38e099d01d6c8de06917698f",
    "shapes": "206dc0a77318ba225cbf59c5bf7dc6bdc4b888e63010400a01a8a21207b6741b",
    "symbols-b-i": "6c37eb4f5d383be98b6afd4b54e34baeab2cb03feaa2cd1b039cde05b23d2d7b",
    "symbols": "df533fcba360f25c9e0a4aadd73df4c08234192cd68cd2a6cbaf8e46ad973c8b",
    "variants": "7192f518e3aa41850d197224a2658a41cb2898157600dccee9adac35f0310c8b",
}


# Keyed by the path inside the staged assets folder. The order is the order of
# the asset integrity list inside the exported HTML.
PINNED_ASSETS = {
    "mathjax/boldsymbol.js": PinnedAsset(
        "mathjax",
        "input/tex/extensions/boldsymbol.js",
        "f7f3415069429d1d70a371961213bd20b78d928b097cdaa2df84848fa6467110",
    ),
    # `\class{askr-hl-n}{...}` on slides needs the TeX html extension.
    "mathjax/html.js": PinnedAsset(
        "mathjax",
        "input/tex/extensions/html.js",
        "7b44445208c13e31b0bff2782ee2ab8d266e83f71a4510ec6c42051ee6265439",
    ),
    "mathjax/speech-worker.js": PinnedAsset(
        "mathjax",
        "sre/speech-worker.js",
        "2c5b0691ac3f7cb7bae7ff22f8c0e86f4ea8e166f6fa98b89e4f1c271e4f61aa",
    ),
    "mathjax/mathmaps/base.json": PinnedAsset(
        "mathjax",
        "sre/mathmaps/base.json",
        "11957a3cb228674cbdb0b6faf95dc462525ab6e98836e94ef56ee6ed23a8632d",
    ),
    "mathjax/mathmaps/en.json": PinnedAsset(
        "mathjax",
        "sre/mathmaps/en.json",
        "f8007b522fa58710ffd495402adeefeba40b5aa76d8fcbf88b1561ec7cf02176",
    ),
    "mathjax/mathmaps/nemeth.json": PinnedAsset(
        "mathjax",
        "sre/mathmaps/nemeth.json",
        "16f30ad5bc7db02bbcce4623b108626f1a73d65660799891f23efd76dcaa333e",
    ),
}
PINNED_ASSETS.update(
    {
        f"newcm/{name}.woff2": PinnedAsset("newcm", f"chtml/woff2/{name}.woff2", sha256)
        for name, sha256 in NEWCM_FONT_SHA256.items()
    }
)
PINNED_ASSETS.update(
    {
        f"newcm/dynamic/{name}.js": PinnedAsset(
            "newcm", f"chtml/dynamic/{name}.js", sha256
        )
        for name, sha256 in NEWCM_DYNAMIC_SHA256.items()
    }
)


EXTENSION_LICENSES = ROOT / "_extensions/askr/licenses"
SCRIPT_LICENSES = ROOT / "_scripts/slides-licenses"

# License notices that are not fetched from an npm archive, keyed by the file
# name the slide downloads give them. The Askr extension already ships six of
# these texts, so they are read from there; `_scripts/slides-licenses/` keeps
# only the notices for tools the extension does not bundle.
LICENSE_NOTICE_SOURCES = {
    "plotly-mit.txt": SCRIPT_LICENSES / "plotly-mit.txt",
    "quarto-mit.txt": SCRIPT_LICENSES / "quarto-mit.txt",
    "askr-mit.txt": EXTENSION_LICENSES / "Askr-MIT.txt",
    "source-sans-ofl.txt": EXTENSION_LICENSES / "Source-Sans-OFL.txt",
    "ibm-plex-ofl.txt": EXTENSION_LICENSES / "IBM-Plex-OFL.txt",
    "schibsted-grotesk-ofl.txt": EXTENSION_LICENSES / "Schibsted-Grotesk-OFL.txt",
    "lucide-isc-feather-mit.txt": EXTENSION_LICENSES / "Lucide-ISC-and-Feather-MIT.txt",
    "quartz-mit.txt": EXTENSION_LICENSES / "Quartz-MIT.txt",
}


def file_sha256(path: Path) -> str:
    """Return the hex SHA-256 of a file, read in 1 MiB chunks."""
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def bytes_sha256(data: bytes) -> str:
    """Return the hex SHA-256 of bytes not yet written, such as an archive member."""
    return hashlib.sha256(data).hexdigest()


def npm_integrity(data: bytes) -> str:
    """Return npm's `sha512-<base64>` integrity string for an archive."""
    return "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode("ascii")


def copy_required(source: Path, target: Path) -> None:
    """Copy a file or folder the build cannot do without, or stop with its path.

    A folder merges into an existing target. Files keep their timestamps and
    permissions (`shutil.copy2`).
    """
    if source.is_dir():
        shutil.copytree(source, target, dirs_exist_ok=True)
    elif source.is_file():
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
    else:
        raise SystemExit(f"Required input is missing: {source}")


def data_uri(path: Path, media_type: str | None = None) -> str:
    """Return a file as a base64 data URI, guessing the media type from its name if none is given."""
    if media_type is None:
        media_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    encoded = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{media_type};base64,{encoded}"


def tracked_files(*patterns: str) -> list[str]:
    """List the checkout's tracked files that match git pathspecs, sorted.

    Paths are relative to `ROOT`. Build output and other untracked files never
    count, and `*` in a pathspec also matches `/`.
    """
    listing = subprocess.run(
        ["git", "-C", str(ROOT), "ls-files", "-z", "--", *patterns],
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    return sorted(path for path in listing.split("\0") if path)
