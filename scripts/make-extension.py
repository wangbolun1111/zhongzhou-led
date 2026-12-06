# -*- coding: utf-8 -*-
"""把站点打包成 Chrome 扩展（MV3）。

MV3 扩展页的 CSP 是 `script-src 'self'`，内联 <script> 会被直接拦掉，
所以这里把每个页面里的内联脚本抽成独立文件再引用。

用法（在 zhongzhou-work/ 下）：
    python scripts/make-extension.py
"""
import os
import re
import shutil
import stat
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "extension")

COPY_FILES = ("index.html", "led.html", "package.json")
COPY_DIRS = ("js", "css", "assets", "scenes", "games", "yanmen", "liu", "echo")
KEEP = ("manifest.json", "background.js", "icons", "安装说明.md")
SKIP_PREFIX = ("assets/source",)

SCRIPT_RE = re.compile(r"<script(?P<attrs>[^>]*)>(?P<body>.*?)</script>", re.S)


def extract_inline(path):
    """把页面里的内联脚本抽成同目录下的 .inline-N.js，返回改写后的内容与文件数。"""
    with open(path, encoding="utf-8") as fh:
        html = fh.read()

    count = 0
    stem = os.path.splitext(os.path.basename(path))[0]
    folder = os.path.dirname(path)

    def repl(match):
        nonlocal count
        attrs, body = match.group("attrs"), match.group("body")
        if "src=" in attrs or not body.strip():
            return match.group(0)
        count += 1
        name = "%s.inline-%d.js" % (stem, count)
        with open(os.path.join(folder, name), "w", encoding="utf-8", newline="\n") as fh:
            fh.write(body.strip() + "\n")
        return '<script%s src="./%s"></script>' % (attrs, name)

    new_html = SCRIPT_RE.sub(repl, html)
    if count:
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(new_html)
    return count


def main():
    # 清空但保留扩展自身的文件（Windows 上只读文件会让 rmtree 失败，先清属性）
    def force_remove(target):
        if os.path.isdir(target):
            for root, dirs, files in os.walk(target):
                for name in files:
                    try:
                        os.chmod(os.path.join(root, name), stat.S_IWRITE)
                    except OSError:
                        pass
            shutil.rmtree(target, ignore_errors=True)
        else:
            try:
                os.chmod(target, stat.S_IWRITE)
            except OSError:
                pass
            os.remove(target)

    os.makedirs(OUT, exist_ok=True)
    for name in os.listdir(OUT):
        if name in KEEP:
            continue
        force_remove(os.path.join(OUT, name))

    for name in COPY_FILES:
        src = os.path.join(ROOT, name)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(OUT, name))

    for name in COPY_DIRS:
        src = os.path.join(ROOT, name)
        if not os.path.isdir(src):
            continue
        dst = os.path.join(OUT, name)
        shutil.copytree(src, dst, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))

    source_dir = os.path.join(OUT, "assets", "source")
    if os.path.isdir(source_dir):
        shutil.rmtree(source_dir, ignore_errors=True)

    # 复制过来的文件可能带着只读属性，先全部放开写权限
    for base, _dirs, files in os.walk(OUT):
        for name in files:
            try:
                os.chmod(os.path.join(base, name), stat.S_IWRITE | stat.S_IREAD)
            except OSError:
                pass

    total = 0
    pages = 0
    for base, _dirs, files in os.walk(OUT):
        for name in files:
            if not name.endswith(".html"):
                continue
            n = extract_inline(os.path.join(base, name))
            if n:
                pages += 1
                total += n
    print("内联脚本抽取：%d 个页面 / %d 段" % (pages, total))

    files = sum(len(f) for _, _, f in os.walk(OUT))
    size = sum(os.path.getsize(os.path.join(b, f)) for b, _, fs in os.walk(OUT) for f in fs)
    print("扩展目录：%d 个文件 / %.1f MB" % (files, size / 1024 / 1024))


if __name__ == "__main__":
    sys.exit(main())
