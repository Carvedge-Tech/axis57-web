# AXIS-57 网页配置器

- 先检查分支、工作区和相关接口。用户当次指示优先。跨项目参考相邻固件仓库的 `docs/DEVELOPMENT.md`、`docs/CONFIG_PROTOCOL.md` 和 `RELEASE.md`。
- 网页管理设备配置、键位、固件与助手下载。修改键位先读取已提交内容，按需写入并回读。切换主机后断开旧网页会话，不自动抢回连接。纯蓝牙不提供网页 WebHID 配置。保留右手 USB 配置与升级，右手有线输入继续关闭。
- 图形按实物和键帽设计，沿用 Carvedge 品牌、AXIS-57 名称、图标与层颜色。说明文案同步所有语言，检查占位符和无设备访问。接收器麦克风免驱，蓝牙麦克风按系统说明安装。
- 修改后按范围执行 `npm run lint`、`npm test`、`npm run test:e2e` 和 `npm run build`。校验各板推荐、文件标识、版本与 SHA-256。不要提交生成的固件包、私有仓库内容、生产资料或凭证。
- 联合发布从固件仓库的 `scripts/release_all.py` 启动。更新网页版本及 CHANGELOG，使用 `scripts/assistant-manifest.mjs` 生成下载清单，维护 `scripts/firmware-recommendations.json`。通过 `scripts/push-org.sh` 使用组织应用推送，核对私有备份。发布后确认最终 Pages 任务、实际下载地址、线上清单和摘要。
