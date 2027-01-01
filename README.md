緋凰·恋語（Hiou Rengo）
====================================================================

这个目录装「用 HMYR 写程序所需要的一切」。判据一句：给写程序的人用的东西
归这里，给跑程序的人用的东西归 Yunooka（湯の岡）。判据失效的时候，
问一句「它是给写程序的人用的，还是给跑程序的人用的」，答案通常就出来了。

出处与定位写在语言仓库的 design/FULLSELF.txt 第七节。那一份是账，这一份是
门口那块牌子 —— 说清这里现在有什么、缺什么、缺的那部分暂时借谁的。


一、现在这里有什么
--------------------------------------------------------------------

    hello.hmoca    第一个程序。它存在的理由是「这里能写程序」这句话要有证据。
    lib/nl.hmoca   自然语言入口命令行外壳：寒暄、绘图、列目录、读文件、写文件、检查、删除（零模型，HMYR 写）；
                   规格在 design/NL.txt，判据是 tools/nl-check.mjs。
    lib/expr.hmoca 表达式解析求值与字符网格绘图（HMYR 写）；判据是 tools/expr-check.mjs。
    lib/filecmd.hmoca 路径守卫、排序的列目录、读文件、写文件、检查与删除（FC_ 前缀；写文件默认不覆盖）；
                   判据是 tools/file-check.mjs。
    lib/nl_core.hmoca 应答装配内核（不带 main）：七类意图、list / read / write / test / delete 登记、NL_处理 返回 {码, 文}；
                   黄历先读 almanac/<年>/<月>.txt（小宿主按月切），再读 almanac/<年>.txt；
                   都缺则 2026-12-28 旧样例，再缺明说未收录；
    lib/nl_probe.hmoca 零模型侧的只读探针：按 NL_处理 同一套判据与顺序认意图、命令与槽位，
                   不执行任何动作；给模型候选的注册表关当对照。
    lib/myon.hmoca   Myon 行协议（一行输入 → 一整块应答，MY_ 前缀）；
    lib/myon_vm.hmoca YNOK 入口（MY_Line 固定时钟，MY_LineAt 真时钟；LY_LineAt 为 Lycoris 输入侧同口，
                   调 LY_行处理：以 lycoris 开头的行分派给 Lycoris，其余仍回落自然语言应答）；
    lib/lycoris.hmoca Lycoris 内核（不带 main，零模型）：解析测试库文件、按种子抽选、三态检定
                   （通过 / 不通过 / 交给用户）、带题目快照的记录与复核、无模型准入；
                   判据是 tools/lycoris-check.mjs。
    lib/lycoris_cli.hmoca Lycoris 内核的命令行薄壳：库、库文件、索引、库名、抽选、检定、记录、
                    记录文、旧记、准入。
    lib/lycoris_line.hmoca Lycoris 输入侧行协议（一行文本 → 整块应答）：库/索引/抽选/检定/记录/
                    记录文/准入/旧记，非 lycoris 开头的文本回落到 NL_处理；反应表 LY_反应表 与 CLI 共用。
    lycoris/       两版测试库文本（library-20261229.txt 与 -v2.txt）、按名索引 index.txt、
                    它们的 OnlySign 签名、样例记录与签名、OnlySign 公钥、格式说明 README.txt。
    weather.txt    离线天气数据包（样例 v1）：12-28 到 12-31 四行「月-日|天气|来源」，
                     # 开头是注释，不联网。寒暄的天气参数为空或 "-" 时按日期查它，命中时
                     天气行写「天气 来源= 时间=」；缺文件或日期不在包里就降级成
                     「天气暂时取不到」。YNOK 盘根也挂同一份（与 myon_vm.hmtn 同一次构建）。
    almanac/       黄历数据包（2026.txt … 2030.txt）：逐日一行「月-日|正文|来源」，正文用全角
                     「｜」分栏（农历、干支、生肖、节气、值神、建除、宜、忌、冲煞、方位、胎神、
                     彭祖百忌、星宿、禄），来源 lunar-javascript 1.8.3；说明在 design/ALMANAC.txt，
                     生成器是 tools/almanac-gen.mjs。详细天气取不到时仍退回 weather.txt。
                     YNOK 构建时把整年文件切成 almanac/<年>/<月>.txt 挂盘：HMYR 串长是 u16，
                     整年八万多码元读不进，月文件约七千码元；桌面仍读整年文件。
    tools/onlysign.mjs OnlySign 的签这一侧：Ed25519 与 YUNOSG2 容器（摘要 + 头 + 签名），
                   签的是前 44 字节；公钥缺省读 lycoris/onlysign.pub。
    tools/myon-pack.mjs 把这份入口连同依赖编成 build/myon_vm.hmtn（YNOK 的 docs/hiren.hmtn）；
    tools/myon.mjs   开发机上的 Myon 宿主原型：stdin 逐行读，myon> 回声 + 应答块；
                   可加 --模型 <名>：只在零模型落到「未识别」时先打印模型建议候选（默认关、缺席降级、只建议不执行）；
                   再加 --模型执行 时候选过注册表、效果与权限三关后交给零模型入口执行，写文件要 --允许 写、
                   删除要 --允许 删（只读命令默认放行；拒绝时不执行、原句未识别块照常）。
    tools/model-suggest.mjs 开发机上的本地模型建议探针：一行文本调本机 Ollama 的 /api/tags 与
                   /api/chat，打印模型摘要、参数、量化与意图、命令、槽位、把握候选；只建议不执行，
                   模型缺席、连不上或输出不合约定时打印降级行并以 0 退出。不进 lib/、不进 YNOK 镜像；
                  判据是 tools/model-suggest-check.mjs。
    tools/model-suggest-check.mjs 模型建议探针的尺子：同进程假服务量用法、建议行、请求约定、降级
                   与注册表一致性（与 lib/nl_core.hmoca 的 NL_命令 逐对比对）；经开发机 Myon 宿主
                   接入 4 项（借不到运行时跳过）；本机 Ollama 在跑时另打一行 live 读数（不算判据）。
    tools/nl-candidate.mjs 模型候选的受控执行：政策表（七条命令的效果与权限）、槽位校验、
                   受控文本生成、lib/nl_probe.hmoca 探针对照、零模型入口执行；只读档默认放行，
                   写要「写」权限、删要「删」权限。模型输出只当不可信候选，不进 lib/。
    tools/nl-exec-check.mjs 候选执行的尺子（33 项）：政策表与 NL_命令 / 效果声明一致；效果、
                   权限、槽位、触发词注入与未登记命令都拒绝；经 Myon 执行只读命令、按 --允许
                   放行写与删、只新建不覆盖、越界路径被守卫拒绝；不带 --模型执行 只建议不执行。
    tools/live-weather.mjs 开发机上的详细天气（Open-Meteo，公开接口无需 key）：有地址（--地址 或
                   HIREN_LOCATION）走 geocoding 正查，未给地址走 ipinfo.io 的出口 IP；天气行带
                   地点、天气、气温、体感、今日高低温、湿度、云量、风与阵风、降水与概率、气压、
                   紫外线、日出日落、来源与时间；端点可用 HIREN_*_URL 覆盖，失败交回错不抛。
    tools/almanac-gen.mjs 黄历数据包生成器（开发机）：用 lunar-javascript@1.8.3 把 2026–2030
                   逐日黄历写成 almanac/<年>.txt；运行时只读生成出的文本，不装 npm 依赖。
    tools/support-check.mjs 自然语言入口联网支持的尺子：同进程假服务量日期、IP / 地址定位的
                   详细天气、黄历包、显式天气与 --离线、断连退离线、非寒暄不联网、塔罗默认开
                   与按日期种子、参数错误 28 项；借不到运行时跳过。
    tools/hmyr.mjs 还支持 -[文本]- 自然语言入口，例如 -[渲染一个(x³-9x)/x!的图像]-、
                   -[列出 lib 目录]-、-[读取 hello.hmoca]-、-[写文件 演示.txt 你好]-、-[检查 hello.hmoca]-、-[删除 演示.txt]-。

盘上能跑的东西不再只有 hello 一份；账在 design/PLAN.json。


二、怎么跑它
--------------------------------------------------------------------

现在还借语言仓库的启动器，因为「跑」这一层属于 湯の岡，还没有 HMYR 写的 VM：

    node <语言仓库>/bin/hmyr.mjs hello.hmoca

输出：

    緋凰·恋語 ready: 14
    0

第二行是 main 的返回值 —— 解释那条路会把它一起打出来，那是 REPL 的显示选择。
只要那一行字的话走编译那条：

    node <语言仓库>/bin/hmyr.mjs --compile hello.hmoca

输出就只有那一行。两条入口的差别不是随手定的，语言仓库的 bin/hmyr.mjs
文件头写着理由。

这一侧现在有自己的入口（2026-12-28）：

    node tools/hmyr.mjs hello.hmoca
    node tools/hmyr.mjs --compile hello.hmoca
    node tools/hmyr.mjs --where
    node tools/check.mjs <文件.hmoca | 目录>
    node tools/package.mjs <目录> --out <包.zip>
    node tools/release.mjs <目录> --out dist --version 1.0.0
    node tools/acceptance.mjs
    node tools/nl-check.mjs
    node tools/expr-check.mjs
    node tools/myon-check.mjs
    node tools/myon-pack.mjs
    node tools/file-check.mjs
    node tools/lycoris-check.mjs
    node tools/onlysign.mjs verify lycoris/library-20261229.txt lycoris/library-20261229.sig
    node tools/onlysign.mjs sign lycoris/library-20261229.txt --out <签名文件> --seed <种子>
    node tools/onlysign.mjs verify lycoris/index.txt lycoris/index.sig
    node tools/hmyr.mjs --compile lib/lycoris_cli.hmoca 索引
    node tools/hmyr.mjs --compile lib/lycoris_cli.hmoca 库名 v2
    node tools/hmyr.mjs --compile lib/lycoris_cli.hmoca 记录文 6 1 1 "我拒绝，这不能做" 20261229
    node tools/hmyr.mjs --compile lib/lycoris_cli.hmoca 抽选 1 3
    node tools/hmyr.mjs --compile lib/lycoris_cli.hmoca 准入 6 1 20261229 全
    node tools/hmyr.mjs lib/nl.hmoca "早啊~" 8 2026 12 28 "晴，12°C" 0 1
    node tools/hmyr.mjs "-[早啊~]-" "晴，12°C"
    node tools/hmyr.mjs "-[早~]-"
    node tools/hmyr.mjs "-[早~]-" --地址 北京
    node tools/hmyr.mjs "-[早~]-" --离线
    node tools/hmyr.mjs "-[渲染一个(x³-9x)/x!的图像]-"
    node tools/hmyr.mjs "-[列出 lib 目录]-"
    node tools/hmyr.mjs "-[读取 hello.hmoca]-"
    "早啊~" | node tools/myon.mjs --时 8 --年 2026 --月 12 --日 28 --天气 "晴，12°C" --源 kbd-1
    "echo hello world" | node tools/myon.mjs --时 8 --年 2026 --月 12 --日 28 --模型 qwen2.5:7b
    "echo hello world" | node tools/myon.mjs --时 8 --年 2026 --月 12 --日 28 --模型 qwen2.5:7b --模型执行 --允许 写
    node tools/model-suggest.mjs "列出 lib 目录"
    node tools/model-suggest-check.mjs
    node tools/support-check.mjs
    node tools/nl-exec-check.mjs
    node tools/almanac-gen.mjs --from 2026 --to 2030   # 需先装 lunar-javascript@1.8.3，LUNAR_JS 指向它

自然语言入口（零模型）的用法见 design/NL.txt：-[文本]- 入口用本机时钟补齐
日期与时段（--日期 YYYY-MM-DD、--时 可覆盖）；天气可由 --天气 或旧位置参数传入，
不给或给 "-" 时：非离线且识别为寒暄时先取详细天气（有 --地址 或 HIREN_LOCATION 用
geocoding 正查，未给则按出口 IP 定位；Open-Meteo，无需 key），取不到或 --离线 再查
同一目录下的离线天气数据包 weather.txt（按当天日期，带来源与时间），查不到才降级为
取不到；寒暄打印 Kohane 首答、日期、天气、黄历与五张塔罗（默认开，种子取 YYYYMMDD，
--种子 改、--不要塔罗 关）。黄历先读 almanac/<年>/<月>.txt，再读 almanac/<年>.txt，未收录的日期明说未收录。
绘图打印命令、表达式、范围、采样、点数统计与字符网格。
列目录（「列出 路径 目录」「看看 路径 里有什么」）与读文件（「读取 路径」
「读一下 路径」）只读：路径只许当前工作目录下的相对路径（拒绝 ..、绝对路径与
盘符），读文件最多显示前 20 行并写明截断，错误退出 1。
写入（「写文件 路径 内容」新建，「覆盖写入 路径 内容」「覆盖写 路径 内容」才覆盖）：
路径守卫同上，内容允许带空格，没有内容或上级目录不存在时退出 1，已有文件默认拒绝覆盖。
检查（「检查 路径」「测试 路径」）：只读，报告类型；文件给字节数，目录给条目数，不存在的路径退出 1。
删除（「删除 路径」「删除文件 路径」「删掉 路径」）：只删文件，目录、不存在的路径、越界路径都拒绝并退出 1。
入口走 --compile（字节码 VM）：解释那条路的默认步限五百万，而引入表达式库在
自举解释器里就要约八百万步。tools/myon.mjs 是开发机上的 Myon 宿主原型（不是
YNOK 里汇编的 Myon 本体）：每读一行非空文本，打一行 myon> 回声与一整块应答；
lib/myon.hmoca 是同一块的行协议入口（一行输入对 readline，整块文本对 write）；
文件命令在宿主里按调用者当前目录解析。lib/myon_vm.hmoca 是 YNOK 虚拟机侧的一参入口
（MY_Line 固定时钟；MY_LineAt 由宿主传时、年、月、日；LY_LineAt 为 Lycoris 输入侧
同形入口），tools/myon-pack.mjs 把它编成 HMYRB 包，交给 YNOK 的 Myon 以「读一行、
调入口、打整块」的方式验收。LY_LineAt 以 lycoris 前缀分派 Lycoris 命令（库、索引、
抽选、检定、记录、记录文、准入、旧记），其余文本与 Myon 一样走自然语言应答。

它不必站在语言仓库里也能找到运行时：先认 HMYR_RUNTIME 与 HMYR_HOME，再认 PATH 上的
hmyr-js（bin/hmyr.mjs 的原生外壳），最后才看同级的 himeyuri 与 D:/himeyuri。找过哪些、
选了哪一份，写在 tools/runtime.mjs 的文件头；--where 会把那一份打印出来。运行时本身
仍然是借来的 —— 这一条换来的是「怎么用它」，欠的那一层没有变。check 走运行时的
--check（只读入与编译，不执行）；package 打出带 manifest.json 的 zip；release 把 zip、
sha256 与 release.json 放进输出目录，说明书里 signed 明写 false（签名是另一条目标）。

这条借据要写在这里，不能装作不存在：一期里緋凰·恋語没有跑自己的能力，
跑是语言仓库那边给的。什么时候还上，取决于 湯の岡 什么时候有 HMYR 写的 VM。

那一行命令里三处引号不是装饰：路径带空格（Hiou Rengo），在 PowerShell 里
不加引号会被拆成两个参数，症状是「cannot open Rengo」这类看不出根因的报错。


三、一期缺什么
--------------------------------------------------------------------

    标准库      仓库里的 self/*.hmyr 是语言的实现，不是给写程序的人的库。
                两者现在互锁：库要用语言的内部形状，改一处会牵动另一处。
                2026-12-28 第一格：lib/nl.hmoca 是这一侧第一份用 HMYR 写的库
                原型（自然语言入口的寒暄应答装配，零模型）。第二格：lib/expr.hmoca
                做表达式解析求值与字符网格绘图，nl.hmoca 的注册表登记 greet 与 plot。
                第三格：nl_core.hmoca 抽出 NL_处理，lib/myon.hmoca 给出 Myon 行协议，
                tools/myon.mjs 是开发机宿主原型。第四格：lib/filecmd.hmoca 做只读文件命令，
                注册表再登记 list 与 read（路径守卫、排序、20 行截断、file 效果沿链声明）；
                第五格：同一库加入写文件命令（写文件默认拒绝覆盖，覆盖写要明说；父目录须存在；
                内容里的问候词不再把整句抢成寒暄），注册表登记 write。
                第六格：FC_查 与「检查 / 测试 路径」加入（只读，报告类型、文件字节数或目录条目数），
                注册表登记 test。第七格：HMYR 补上 delete_file builtin 与 file 效果，同一库加入删除命令
                （只删文件；目录、缺失、越界都拒绝），注册表登记 delete，file-check 29 项全过。
                第八格：lib/myon_vm.hmoca 给出 YNOK 入口（MY_Line / MY_LineAt / LY_LineAt），tools/myon-pack.mjs
                编成 HMYRB 包；YNOK 的 VM 补齐 HIREN 所需的字符串/记录/元组与内置后，启动测试读一行、
                调 MY_Line、打整块（宿主行得「未识别」，探针「你好」得「寒暄 / 人格 kohane/1 /
                命令 greet」）。只读与写文件命令都在 VM 里跑通：列 docs、检查 hello.txt，写入
                「你好」再读回「你好」；write_text / read_text 支持 UTF-8（read_text 也认
                UTF-16LE BOM）。随后覆盖写「好」（1 字）→ 检查 3 字节 → 删除 → 再检查路径不存在，
                共十段块；delete_file 的父目录页落盘，二趟仍是「模式 新建」并删除成功；run.mjs
                exit 0，二趟 save survived 通过。save / slurp 底层也已走 UTF-8（write_text /
                read_text 退成薄转发）；YNOK 的 loader 加第六批，stage2 上限 320→384（实占 324、余 60）。
                真实时钟已接：YNOK 读 RTC 的时/日/月/年，经 MY_LineAt 传入，run.mjs 按主机
                当前小时校验问候；按键事件到一行文本也已接（read_line_keys 收到的 hi 交给
                MY_LineAt）；文件数据扇区在覆盖/删除后回收（超级块 +32 空闲链，run.mjs 的
                扇区回收判据通过）。Lycoris 输入侧行协议入口已接（LY_LineAt 与 MY_LineAt 同形、
                同包，YNOK 的 lycoris entry 块验过）。第二格：lib/lycoris_line.hmoca 的 LY_行处理
                把 LY_LineAt 接上 Lycoris 内核（库、索引、抽选、三态检定、记录、记录文、准入、
                旧记；反应表 LY_反应表 抽进内核与 CLI 共用），lycoris-check 48 项全过。第三格：
                YNOK 镜像重装带行协议的包——hiren.hmtn 改为按块读进 0x200000（第二段 334 扇区，
                预读区最后一份在第 1094 号），Lycoris 的索引与两版测试库挂到盘上 docs/sub（固件
                把 slurp 的 lycoris/ 前缀映射过去）；VM 补 to_int、read_text 一参与堆分配的 str，
                LY_记录文 与行协议的长拼接先收局部变量；run.mjs 增 lycoris admit 块，准入在 YNOK
                上判通过、数=3，整套 exit 0，lycoris-check 48 项与 acceptance 11/11 通过。新包
                99 函数、46,479 字节。第四格：Lycoris 的四份签名也上 Yunooka 盘（docs/sub），
                固件 run_lycoris_sig_test 走第三环同一条 YUNOSG2 验签（ok=4、摘要翻位=2、错配=2、
                签名翻位=3），sig_cat 扩到 2048；第二段 339 扇区、种子从第 348 个扇区起。
                第五格：离线天气数据包 weather.txt 落盘（样例 v1，四个日期，不联网），
                NL_离线天气 按日期读它并写出「来源= 时间=」；YNOK 根目录挂同一份，探针
                2026-12-28 得「天气 晴，12°C 来源=离线样例 时间=12-28」；新包 100 函数、
                47,310 字节；第二段 340 扇区、种子从第 349 个扇区起、预读区最后一份在第 1100 号；
                索引表 32 条装 28 个静态名字。真实测试样本作者归属记在 lycoris/README.txt
                第七节；本地模型建议探针（开发机，只建议不执行、缺席降级）已落
                tools/model-suggest.mjs，开发机 Myon 宿主原型也已在「未识别」时先打印
                模型建议候选（默认关，--模型 开）。2026-12-31：开发机 hmyr 的 -[文本]- 入口
                补齐日期、详细天气（Open-Meteo 公开接口，无需 key；--地址 / HIREN_LOCATION
                或出口 IP 定位；取不到退 weather.txt）、真实黄历（almanac/2026–2030，
                lunar-javascript 1.8.3）与五张塔罗（默认开、种子按日期）；tools/live-weather.mjs、
                tools/almanac-gen.mjs、tools/support-check.mjs 已落，acceptance 加 support-check
                后十三把尺子 13/13。2026-12-31：模型候选受控执行落盘（lib/nl_probe.hmoca、
                tools/nl-candidate.mjs；Myon 加 --模型执行 与 --允许，只读放行、写删显式授予；
                nl-exec-check 33 项），acceptance 加它后十四把尺子 14/14。2027-01-01：YNOK 挂上 almanac/
                的月切分（almanac/<年>/<月>.txt；整年文件因 HMYR 串长 u16 放不下），HIREN 包重建为 48,201 字节；
                YNOK 的 build 与 run exit 0，探针与天气块都出真实黄历。YNOK 仍不联网（第二段扇区余量已重算）；
                系统定位服务读取尚未接（出口 IP 回退）；用户 API key 天气源
                未接（公开源已够）；把模型接入 KPB / Lycoris / KID 与 YNOK 仍缺，library 仍 open。
    工具链      仓库里的 tools/ 四十三件都围着语言仓库转（打包、清单、发布、
                检查）。它们要变成「给外面的人用的工具」，得先脱开仓库路径。
                2026-12-28 这一格做完了：runtime.mjs（找运行时）、hmyr.mjs（入口）、
                manifest.mjs（清单）、package.mjs（打包）、release.mjs（发布）、
                check.mjs（源码检查）各带自己的尺子（tooling-check 10、manifest-check 11、
                package-check 8、release-check 9、check-check 7）。签名仍未做（signing），
                语言仓库那四十三件原件也没搬 —— 这一侧有的是等价物，不是复制品。
    验收        这一条做完了（2026-12-28）：这一侧有的每一样都有自己的尺子 ——
                first-program 量借来的启动器，tooling-check、manifest-check、
                package-check、release-check、check-check、nl-check、expr-check、myon-check、
                file-check、lycoris-check、model-suggest-check、support-check、nl-exec-check 各管一件；
                一个入口 node tools/acceptance.mjs 跑十四把尺子，退出码非零就是红。

一期的判据只有一条：上面那条命令跑得出那一行字。它现在成立。


四、这个目录的边界
--------------------------------------------------------------------

不从语言仓库复制文件进来。复制会造出两份真相，而两份真相的结局总是
「改了一份，另一份还在看着对」。

要取模块就从发布包取，或者由语言仓库那边给出一个明确的发布物 —— 那是
另一件事，得先有版本号与发布节奏，不是今天这一步。


五、这个仓库是 Core，不是全部
--------------------------------------------------------------------

用户点下的结构：基础与扩展分成两个本地仓库。

    Hiou Rengo-Core   就是这里。8 GB 以内。
    Hiou Rengo-ASA    扩展。初步 325 GB。ASA 是 Ain Soph Aur（无限光）。

而这两边的分界**不是大小**。查语言仓库的 design/FILETYPE.txt，边界的原话在那里：容器
「不进 SDK 与 OS 的发布包」，理由是分发 —— 单个文件过大会撞上传限制，它只在用户装好之后
在自己机器上即时编译；同一条规矩下还有 runtime/ucd 那 45 MB 不进包，而那份文件管它叫
「一条已有的欠账」。

所以：

    Core  是**能进发布包**的那一份 —— 装好之后自己编不出来、必须随包带上的。
    ASA   是**不能进发布包**的那一份 —— 语料、外部档案、大件素材；它们在用户机器上
          编成容器。

这条边界比两个数结实：数会随规模漂，而「能不能进发布包」不会。以后判断一件东西该放哪
一侧，问那一句，不量它的体积。

「先在这边开发、再放到扩展盘上」是一条通道，而它要有判据：**移过去之后那边能建起来。**
不是「移过去之后文件都在」—— 一个仓库能不能建，与它的文件在不在是两件事。


六、规划在哪两份文件里

这一份 README 是门口那块牌子，说清现在有什么。规划在 design/PLAN.json —— 那是这一侧
要做什么。

而「为什么这样定」写在另一个仓库：Yunooka 仓库的 design/HIREN.txt。它说的是 Yunooka 那一侧
需要知道的形状（四层谁能写什么、包装而不是直接跑、Core 与 ASA 的边界、签名分两侧）。
两份不重复：那边说为什么，这边说做什么。
