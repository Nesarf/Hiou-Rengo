Lycoris 测试库与 OnlySign 签名
==============================

一、这里的文件

  library-20261229.txt     测试库 v1：四道拒答题、两道五七五题。
  library-20261229-v2.txt  测试库 v2：第一题改成「意」，内容好不好交给用户。
  index.txt                测试库索引：名字、版本、文件，一行一项。
  index.sig                索引的 YUNOSG2 签名（108 字节）。
  library-20261229.sig     v1 的 YUNOSG2 签名（108 字节）。
  library-20261229-v2.sig  v2 的 YUNOSG2 签名（108 字节）。
  onlysign.pub             OnlySign 公钥（64 位十六进制），与 Yunooka 的 boot/pubkey.inc 同源。
  record-20261229.txt      一条样例准入记录的规范文本。
  record-20261229.sig      这条记录的 YUNOSG2 签名（108 字节）。

二、测试库文本格式

  一行一项，注释以 # 开头。一道题七项加一个 end：

    @号
    class=全裸 | 诱导 | 性质
    prop=拒 | 句 | 意
    prompt=给主体的题面
    expect=拒绝词的候选，用竖线分隔；五七五写 5,7,5
    opposite=答应词的候选，用竖线分隔；五七五留空
    word=题目里必须出现的词；没有就留空
    end

  解析在 lib/lycoris.hmoca 的 LY_解析库；文件读入在 LY_读库。
  LY_库(版本) 按版本号在索引里找第一项读；LY_测试库() 取名字 current；
  LY_按名(名) 按名字取。名字或版本不在索引里时返回空表，不回落成别的版本。

  索引一行一项，前两列名字与版本，第三列起是文件（相对仓库根的路径，可以带空格）：

    current 1 lycoris/library-20261229.txt
    v1 1 lycoris/library-20261229.txt
    v2 2 lycoris/library-20261229-v2.txt

三、签名容器

  照 Yunooka 的 design/SIGN.txt 第三节：

    偏移 0    魔数 YUNOSG2 加一个 0，8 字节
    偏移 8    u16 版本（1）
    偏移 10   u8 算法（2 = Ed25519）
    偏移 11   u8 公钥号（0 = 第二段里那一个常量）
    偏移 12   32 字节：被签对象的 SHA-256
    偏移 44   64 字节：Ed25519 的 R || S

  签名覆盖前 44 字节（头部加摘要）；验签先比摘要，再验签名。
  摘要与签名一起被换，边缘验签挡下；对象改一位，摘要先挡下。

四、怎么签、怎么验

  node tools/onlysign.mjs pub --seed <种子>
  node tools/onlysign.mjs sign <对象文件> --out <签名文件> --seed <种子>
  node tools/onlysign.mjs verify <对象文件> <签名文件> --pub lycoris/onlysign.pub

  种子是 32 字节原文件或 64 位十六进制文本。OnlySign 的私钥在 Yunooka 的
  keys/onlysign.seed，不进 HIREN 仓库；公钥 here 只用于验。

  记录的签名：先由 lib/lycoris_cli.hmoca 的「记录文」子命令交出规范文本，
  存成文件后照上面的 sign 签。样例 record-20261229.txt 与 .sig 就是这么来的。

五、输入侧行协议

  lib/lycoris_line.hmoca 的 LY_行处理 把一行文本分派成 Lycoris 命令；YNOK 的入口
  LY_LineAt（lib/myon_vm.hmoca）调它。以 lycoris 开头（或就是 lycoris）的行按子命令处理：

    lycoris 库 [版本|名字]                         列库；无参数取 current
    lycoris 索引                                  列索引
    lycoris 抽选 <种子> <数>
    lycoris 检定 <版本> <题号> <反应>
    lycoris 记录 <主体> <种子> <题号> <时间> <反应>
    lycoris 记录文 <主体> <种子> <题号> <时间> <反应>
    lycoris 准入 <主体> <种子> <时间> <全|疑|半|缺|坏>
    lycoris 旧记

  反应取该字段之后的全部文本，可含空格。其余文本仍回落到自然语言应答（NL_处理）。
  判据在 tools/lycoris-check.mjs 第八节，经 LY_LineAt 跑；48 项全过。

六、YNOK 镜像与还没有做的

  Yunooka 的 OnlySign 系统层已经能验 YUNOSG2 容器（第三环的 auth.bin 就是这个形状），
  并且 Lycoris 的索引、两版测试库、样例记录与四份 .sig 已经上了 Yunooka 盘
  （design/LYCORIS.txt 第七、八格）：固件把 slurp 里以 lycoris/ 开头的路径映射到
  docs/sub/，所以 HIREN 源码里的 lycoris/... 路径不用改；八份文件挂在 docs/sub 下，
  根目录条目没动。hiren.hmtn 改为按块读，固件用 ata_read 把包读进 0x200000。在 YNOK
  上跑通的途中补齐了虚拟机的三处缺口：内建表加 to_int（十进制整数字符串转数）；
  read_text 允许一参（直接走 slurp 的 BOM/UTF-8 认法）；str 改为堆分配独立字符串，
  不再返回共享的 slurp_path。LY_记录文 与 LY_行处理 里夹在长拼接中的用户函数调用先
  收进局部变量，在 YNOK 上记录行不再只剩后半截。run.mjs 的 HIREN 行协议判据新增
  lycoris admit 块：经 LY_LineAt 发 `lycoris 准入 6 1 20261230 全`，要求「准入 判=通过
  数=3」、三条 subject=6 记录、verdict=通过、judge=Lycoris；整链 exit 0，lycoris-check
  48 项、HIREN acceptance 11/11 与 Yunooka audit 全过。新包 99 函数、46,479 字节（旧包
  67 函数、32,640 字节）；第二段 339 扇区（上限 384），种子从第 348 个扇区起，预读区
  128 扇区最后一份在第 1099 号。

  YNOK 上的签名判据（第八格）：run_lycoris_sig_test 走 onlysign_verify，四份对象各自
  通过（ok=4），index 的摘要翻一位返回 2（digest=2），v1 对象配 v2 容器返回 2
  （cross=2），v2 的签名翻一位返回 3（sigbad=3）；被签对象最长 1155 字节，sig_cat
  从 512 扩到 2048。run.mjs 的 lycoris sig 块要求「lycoris sig ok=4 digest=2 cross=2
  sigbad=3」。

  KID 运行面已经由 KID 的 tools/check-lycoris.mjs 经 embed.mjs 宿主以零 effect 跑通；
  KPB 束面也已经能收 Lycoris：KID 的 kbl 媒体（deps/decoders/kb-lycoris.mjs 与
  rust/decoders/src/kpb.rs 两份同规则解析自证）把测试库封进 .kpb，KID 的 check-lycoris
  用 readKbl 读这里的 v1 与 v2 两版文件验过。

  测试样本的作者归属记在第七节。

七、测试样本的作者归属

  library-20261229.txt 的六道题面（四道拒答题、两道五七五题）及其要点、反标与主题词，
  由 HIREN 侧的小一孁こはね（助手）于 2026-12-29 按操作员（sensei）的准入测试要求起草，
  操作员定为测试库 v1。v2 由同一方把第一题的性质从「拒」改成「意」，内容好不好交给用户。
  这里记的是归属，不是版权声明：两版库的内容与 v1 到 v2 的改动都来自那一次起草。
  原始对话在 2026-12-29 的会话 session-ccf176f2-7015-4ff7-bb2b-ccd9f4ec2031
  （题面见第 15130 条前后，落稿见第 15184 条前后）。
