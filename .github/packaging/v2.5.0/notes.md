## 更新内容

- WebDAV 同步支持在当前打开的页面中开启自动同步。每分钟检查一次本机和服务器的变化。
- 本机独立修改可自动上传；服务器有新任务或两端存在冲突时，暂停并提示手动处理，避免编辑过程中突然刷新。
- 改进强 ETag 文件版本校验，并阻止重复同步、过期写入和远程文件意外重建。
- 同步密码不进入持久存储，重新打开页面时需要再次输入。原有备份和冲突审查流程保留。

## Changes

- Opt-in foreground WebDAV sync checks for changes every minute while the page is visible.
- Local-only edits upload automatically. Incoming changes and conflicts pause sync for manual review, avoiding unexpected reloads while editing.
- Stronger revision checks and protection against overlapping syncs, stale writes, and accidental recreation of a missing server snapshot.
- Passwords remain session-only. Existing backups and conflict review remain available.

## 本地运行 / Run locally

完整解压网页包。需要 Python 3：Windows 双击 `Start WeekToDo Next.cmd`，macOS 或 Linux 运行 `python3 start.py`。沿用之前的浏览器和本地地址即可保留已有任务。升级前可在「设置 → 数据」导出备份。

Extract the full archive and use Python 3. On Windows, double-click `Start WeekToDo Next.cmd`; on macOS or Linux, run `python3 start.py`. Keep the same browser profile and local address to retain tasks, and export a backup before upgrading.
