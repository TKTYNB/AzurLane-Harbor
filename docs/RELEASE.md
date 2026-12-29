# Windows 发布流程

以 Git 中的版本为准。应用内「全量更新」只更新资料。程序版本通过 Git 标签和 [GitHub Releases](https://github.com/TKTYNB/AzurLane-Harbor/releases) 发布。

## 1. 准备版本

- 在 Windows x64 安装 Git、Python 3.11+ 和 Node.js 18+。发布到 GitHub 另需已登录、有目标仓库权限的 GitHub CLI。遵循[维护指南](MAINTENANCE.md)更新版本、说明和测试。
- 核对 `%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe` 和 `System.Web.Extensions.dll` 可用。先运行 `python -B tools/test_trials.py` 验证 C# 编译和推演，再运行 `python -B enemy_cache_test.py` 检查三服的临时构建与失败保留。两项都使用合成样本。
- 从干净的本地分支开始。按文件选择暂存项，查看 `git status --short`、`git diff --cached --stat`、`git diff --cached --check` 和 `git ls-files`。不要加入实际账号、同步流量、生成的游戏数据库、个人编队、本地配置或 Git 凭据。
- 运行 `python -B tools/check.py`，再按需运行 `python -B tools/build_data.py JP CN EN` 和 `python -B tools/check.py --full`。把数据源变更、未覆盖项目和实测边界写进版本说明。提交后检查工作树干净，确认 `git remote -v` 目标正确。

## 2. 创建安装包

在仓库根目录运行以下命令。脚本从 **Git 暂存区** 导出并按白名单选文件。正式构建时暂存区应等于待发布提交，且打包脚本本身没有本地修改。

```powershell
python -B tools/windows_setup.py
Get-FileHash -Algorithm SHA256 -Path dist\*.msi
```

脚本通过固定的 URL 下载 Windows CPython 嵌入版和 WiX 3.14.1 到 `build/downloads/`，校验固定 SHA-256 后临时解压，生成 `dist/` 下的 MSI 和同名 `.sha256`。升级工具链时重新核对来源、文件哈希、Python 许可、路径文件和首次更新。保留 `tools/setup.wxs` 的 UpgradeCode 与每个相对路径的组件 GUID 规则。每次发布增加三段式版本号，避免重复发布同一版本的多个 MSI。

推演程序由打包脚本直接读取 `git show :BattleTrials.cs` 后在临时目录编译。先确认 `BattleTrials.cs`、`trials.py`、`enemy_cache.py` 和敌方构建器已纳入该提交。安装包应只包含本次生成的 `runtime/BattleTrials.exe`，不要复用源码运行时的 `build/trials/`。安装机器需要可运行该程序的 Windows .NET Framework。公开配置缓存、分关敌方资料与本地档案都不随安装包发布。

只支持当前用户安装，目标目录为 `%LOCALAPPDATA%\AzurLane-Harbor`。快捷方式使用 `runtime\pythonw.exe` 启动 `Harbor.pyw`。卸载仅移除受安装器管理的文件和快捷方式，快照、下载的资料和浏览器数据可能保留。发布前核对[运行时声明](../THIRD_PARTY.md)。本版安装包未经代码签名，SHA-256 用于核对下载文件的一致性。

## 3. 先验证后发布

1. 用 `msiexec.exe /a "安装包绝对路径" /qn TARGETDIR="新的空测试目录"` 解包。确认 `runtime/LICENSE.txt`、`docs/runtime-licenses/`、`static/lucide-license.txt`、`LICENSE`、`THIRD_PARTY.md` 都在，且没有账号、下载数据库、日志或绝对本机路径。
2. 在解包后的 `AzurLane-Harbor` 目录设置一个空闲的 `HARBOR_PORT`，执行 `.\runtime\python.exe -B server.py --serve`，访问对应回环地址。无档案应显示区服和全量更新。验证公开资料能联网构建，首次同步不默认勾选。不要为发布试验采集他人账号。
3. 在解包目录核对 `runtime/BattleTrials.exe`、`trials.py`、`enemy_cache.py`、`data/build_enemies.py` 和 `data/build_enemy_weapons.py`。用下文合成请求验证安装版运行时。完成公开资料构建后，可在已停止服务的临时安装副本中运行 `.\runtime\python.exe -B -c "import enemy_cache as e; e.refresh('JP', 1504, print); print(len(e.read_stage('JP', 1504)['weapons']))"`。这一步联网拉取日服公开资料并生成 `data/enemies_1504.json`。确认该表提交号与日服 `campaign.json` 一致，且 15-4 的三个 Boss 战都有样本。
4. 有独立 Windows 测试机时，继续测试双击安装、开始菜单启动、旧版升级、卸载和本地数据保留。未验证的步骤写入 Release。不要仅因可以解包就推断所有安装路径都已验证。

在解包后的程序目录执行下列命令。仅两艘模拟舰船，预计输出一轮即可通关。检查 `clears` 为 10，`rows[0].meanTime` 为 5。

```powershell
$sample = '{"seed":19,"trials":10,"fights":[{"duration":10,"boss":true,"hp":100,"ships":[{"hp":200},null,null,{"hp":100},null,null],"outgoing":[{"ship":0,"t":5,"damage":120}]}]}'
$sample | .\runtime\BattleTrials.exe | ConvertFrom-Json | Select-Object clears, rows
```

## 4. 推送与发布

回到仓库根目录。以下示例需改为实际版本。先推送审阅后的提交，建立带注释标签，再上传两个文件。发布前在 GitHub 草稿中核对风险说明、范围、SHA-256 和下载文件名。

```powershell
$version = '3.3.0'
$tag = "v$version"
$msi = "dist/AzurLane-Harbor-$version-win-x64-Setup.msi"
git push origin main
git tag -a $tag -m "Harbor $version"
git push origin $tag
gh release create $tag $msi "$msi.sha256" --verify-tag --draft --title "Harbor $version · Windows x64" --notes-file "docs/releases/$tag.md"
gh release view $tag
gh release edit $tag --draft=false --latest
```

发布后重新下载文件核对校验值，将标签对应的提交和安装包测试结果记录在发布说明中。已经公开的版本若需修复，请以新提交和新版本发布。
