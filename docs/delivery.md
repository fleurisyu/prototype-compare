# 统一原型交付格式 · ui-delivery/1

## 交付给谁

产品负责人直接打开交互 HTML 体验。开发 AI 用同一组 ID 输出实装文件。对照台读取文件中的静态画面和动作声明。一个文件对应一个项目的一个页面，可以包含多个状态。每次评审只比较一对状态。

## 两种载体

- 独立 JSON 使用 `.prototype.json` 或 `.implementation.json` 后缀。
- HTML 在页面中嵌入唯一的 `<script type="application/json" id="ui-delivery">`，内容为下面的完整 JSON，最后加 `</script>`。在生成 HTML 时用 `JSON.stringify(spec).replaceAll('<', '\\u003c')` 写入，避免内容意外结束数据块。独立 JSON 无需另做 HTML 转义。
- 可交互页面和静态状态应读取同一份数据。导入器只读取清单，不会执行交互脚本。更新参数后另存新版本，各状态及组件 ID 保持不变。

## 最小示例

```json
{
  "format": "ui-delivery/1",
  "type": "prototype",
  "projectId": "trip",
  "pageId": "card",
  "version": "d1",
  "name": "行程卡",
  "viewport": {
    "width": 390,
    "height": 480
  },
  "css": "body{margin:24px}button{width:180px;height:48px;color:white;background:#146750;border:none;border-radius:10px}",
  "states": [
    {
      "id": "idle",
      "name": "未加入",
      "html": "<button data-ui-id=\"trip.join\" data-ui-name=\"行程按钮\">加入行程</button>"
    },
    {
      "id": "joined",
      "name": "已加入",
      "html": "<button data-ui-id=\"trip.join\" data-ui-name=\"行程按钮\">已加入</button>"
    }
  ],
  "actions": [
    {
      "id": "join",
      "componentId": "trip.join",
      "trigger": "click",
      "from": "idle",
      "to": "joined",
      "durationMs": 640,
      "easing": "ease-out"
    }
  ]
}
```

## 匹配与测量

1. 格式名固定。原型为 `prototype`，实装为 `implementation`。两侧共用 `projectId`、`pageId` 和状态 `id`，版本号可以不同。所有 ID 和版本号由 1–80 个英文字母、数字、下划线、连字符、点或冒号组成。显示名称可用中文。
2. `viewport` 使用 CSS 像素。宽 240–2560、高 200–3200，总面积最多 450 万像素。推荐两侧使用同一尺寸。对照台按共同视口呈现首屏，修改视口后须检查是否发生裁切。
3. `css` 是共享的内联 CSS。`states[].html` 是该状态独立、静止、可呈现的 HTML 片段。每个状态在片段中给关键组件写唯一的 `data-ui-id`，推荐另写 `data-ui-name`。同一组件跨状态复用 ID。列表中的不同实例使用稳定业务键，不能以显示名称或排序序号代替身份。
4. 组件的位置、宽高来自静态画板中的可见边界与布局测量，样式来自浏览器计算样式。截图标记会裁切到视口，未裁切数据在属性表里。不可由可见框推断点击范围。组件属性和像素补查是两类证据。
5. `actions` 可省略。动作 ID 唯一，触发组件须存在于 `from`，`to` 必须是已有状态。两边的动作、组件、触发方式、起止状态一致时比较时长和曲线。未知时长用 null 或省略，0 表示明确无过渡。时长单位为毫秒，曲线用 CSS 名称或表达式。只表示声明值，不能证明流畅或可点击。
6. 普通 HTML 无需改造即可尝试静态对比。按组件 ID、相同角色下的唯一元素 ID 或唯一文字建议配对。重复或不确定时由人核对。仅比较画面可跳过结构。结构未覆盖的地方可能得到图片差异候选。
7. 每个输入不超过 16 MB，最多 30 个状态、200 个动作。每侧最多列出 150 个可见组件。优先用内联样式和 PNG、JPEG、WebP 的 data URL 图片。脚本、外链、网络字体、动态 Canvas 和依赖登录的内容不能在静态导入中重现。资源受限时先核对预览。

## 可选扩展 · 从截图标注生成原型

当顶层 `evidence.kind` 为 `image-regions` 时，`evidence.width` 和 `evidence.height` 是底图像素宽高，单位为 `imagePx`。画板仍用 CSS 像素。每个状态的 `html` 包含一张内嵌底图和带 ID 的标注或重建层，`regions` 只记录确认过的框。底图、框和交互设置可由「设计图转原型」重开。每个状态应使用同尺寸底图，重开时只读取底图和结构化标注，重新生成静态片段。

单个标注的写法如下。

```json
{"id":"lake.join","name":"行程按钮","rect":[32,683,416,58],"source":"detected","confirmed":true}
```

- `rect` 按左、上、宽、高记录原图整数像素。横向乘以画板宽除以原图宽，纵向乘以画板高除以原图高。取值不能越出底图。
- `source` 可取 `detected`（自动识别后确认）、`adjusted`（调整过识别框）、`manual`（手绘）、`svg`（矢量图层）。每个框的 ID 与状态里的标签一一对应。各状态的同一组件可以共用 ID，先核实身份。
- 只将明确设置的跳转写入 `actions`。每个组件在同一状态最多一个点击去向，淡入 0 至 5000 毫秒。示例已经预设往返操作。用户上传的新图没有默认跳转。
- 给开发实现时复用项目、页面、状态、组件和动作 ID。按原图还原真实组件，避免用整张底图加透明框充当实装。标注框只代表设计意图，禁止从空白标注层推断文案、字体、背景、圆角、真实点击范围或性能。空白标注层仅比较标注几何和同一动作声明，另保留像素补查。没有标注的组件不能直接判成开发多做。
- 编辑器支持 1 到 6 个状态，每个 1 到 96 个确认框。导出自含底图，受单状态 HTML 及总文件大小限制。普通标准原型不需要此扩展。

## 可选扩展 · 矢量组件和原样切片

沿用 `ui-delivery/1` 和 `evidence.kind = image-regions`。原始 SVG 可直接预览配对，完整的可编辑交付需从「设计图转原型」生成。每个状态保留一份静态预览。读取器不认识矢量字段时仍可显示内嵌底图和确认框。

- `states[].svg` 为从允许的元素与属性重新构建的自包含 SVG 字符串，画板宽高对应原图像素。不得将外来文件直接作为可执行页面加载。编辑器重开时重新检查元素、资源、深度、图层索引、重复引用和尺寸，重测图层，再生成预览。
- `regions[].svg` 与来源 `source = svg` 同时存在。kind 为 button、text、shape 或 card。parts 按重建后 SVG 的文档顺序从 0 起，对 rect、ellipse、circle、polygon、polyline、path、line、text 编号，排除 defs、clipPath、linearGradient、radialGradient 内部元素。一个叶节点只可属于一个已确认组件。text 是最长 100 字符的对比摘要，完整文本见 SVG。style 只列出可读属性，颜色使用 rgb，字号和圆角为换算后的 CSS 像素，字重为字符串。未提供的值不可从空白标注框推断。
- `regions[].cut` 只用于位图，含原始像素框 origin 与六位十六进制纯色 mask。裁剪内容由完整底图与 origin 得出。rect 记录移动后的目标框。cut、layer、svg 互斥。切片只比较几何数据和已配置动作，不能作为可编辑文字交付。
- 原型只交付确认过的组件和明确配置的动作。无动作声明的 SVG 不产生默认跳转或时长。跨状态同步同一 ID 时，只选择要覆盖的文案或样式。自动顺序编号不能证明图层相同。对照台任务中 evidence 为 `svg-layers` 代表图层读数，按实际勾选项修改，并核对原型、实装和目标状态。
- 交付中的画面会保留未确认图形和可能被遮挡的信息。原型与评审分开保存，不将复查存档当作设计源文件。

位图切片可选 `cut.repair`。省略时使用 mask 纯色。mode 为 blend 时，corners 依次记录左上、右上、左下、右下的六位十六进制颜色，trim 为是否尝试移除从切片边缘连通的旧底色。mode 为 sample 时，rect 是原图内与 origin 同尺寸、互不重叠的取样矩形。交付 HTML 包含已生成的补底和切片，重新编辑时依据参数和原图生成。估算值不能作为原始背景的实测值。

## 给开发 AI 的交付要求

请在可运行的项目中切换到相同样例数据和状态，导出不含账号、令牌、私密数据的实装静态片段与必要样式。复用设计侧标识，实装值来自真实页面或构建配置。不要把设计参数复制成实测结果。没有可靠来源的动效参数留空。不要为了评审改动正式项目的业务行为。

## 可复查的输出

评审文件 `.review.json` 保留这一状态的截图、差异属性与决策。不会保存上传 HTML 源码。重新选状态需保留原文件。给开发 AI 的任务包使用 `tasks.json` 的 `change` 清单。组件内部按 `staticComparison.changes[].decision` 逐项执行。给人看的网页报告使用同一编号和取舍。不要把 `pending`、`keep` 或 `reviewOnly` 当成修改指令。

配套的 [JSON Schema](ui-delivery.schema.json) 描述字段与取值，ID 唯一性、跨状态引用、视口面积和组件标签由导入器另行检查。

## 项目批量验收与运行快照

项目入口同时接收多个标准 HTML 或 JSON。项目 ID 必须相同。以页面 ID、状态 ID、视口宽高组成一组，每组只接收一份 A 和一份 B。先导入原型清单能显示缺少实装的状态。只有已导入的状态进入统计，未提供的页面不计入分母。每份项目存档采用 `ui-review-project/1`，包含已配对的单页评审和缺一侧的画面与读数，扩展名为 .project.json。

由可信本地测试项目生成的 `implementation` 允许附带 `evidence.kind = runtime-snapshot`、`capturedAt` 和 `scale = 1`。每份文件保存一个状态。状态 HTML 含内嵌 PNG 和标识层，`measurements` 按组件保存 `key`、`name`、`role`、`txt`、`rect` 和 `style`。对照台直接校验图片与测量数据，忽略标识层的占位样式。坐标是浏览器视口内实测的 CSS 像素，动作速度仍需独立证据。

项目任务包的 index.json 使用 `ui-project-tasks/1`。索引中的 `file` 指向当前状态的单页任务，空值表示该状态不下发修改。逐状态按 `change` 列表处理。问题编号只在同一页面、状态与视口内有效，不能跨页合并。汇总不包含完整画面，若任务缺少判断依据，另取相关单页图文证据。

## 修复版 C 的交付和读取

开发 AI 交回同项目、页面和状态的 `implementation` 文件，保留原组件与动作 ID，更新版本号，使用原评审视口。动作缺少可靠来源时保留未知。复查读取的 A、B、C 静态证据保存在评审文件，包含画面、组件的可见文字和样式，不存原始上传代码。旧档缺少 B 组件快照时，清单外属性核对受限。

复查任务包中 `current` 为 C。只处理 `change` 内的任务。结构化属性仅执行 `recheck.checks` 中 `decision` 为 `change` 的条目，`reference` 指明取 A 或 B，`expected` 给出目标，`actual` 是 C 读数。保留项的恢复目标是 B。截图及手工意见依照该任务的目标来源和人工备注。不要根据整张对照图扩大修改范围。额外变化 `additionalReviewOnly` 只作提醒，不自动修改。

## 可选扩展 · 人工重建层与动效证据

截图原型中，确认框可以有 regions[].layer。kind 取 text、button 或 card，text 最多 100 字。fg、bg、mask 分别是文字、背景、原处补色，均为六位十六进制色值（带 #）。origin 为重建时覆盖的原图矩形，移动只改 rect。size 为 6–200 的整数字号，weight 为 400、500、600 或 700，radius 为 0–300 的整数圆角。字号与圆角用画板 CSS 像素。卡片绘制在其他重建层下方。

交付的静态 HTML 与层数据保持一致。对照台对重建层额外比较文字、背景、圆角和有文字时的文字色、字号、字重。这些值来自用户设置和颜色取样。不能由此认定原设计源文件的字体、布局约束、点击范围或遮挡内容。移除编辑层即可恢复底图，分享前务必在原图上处理隐私。

动作声明仍用 actions。录屏另用独立的 motion-review 0.1 任务与 motion-archive 0.1 存档。任务的 tracks 顺序为目标 A、实现 B。declaredMs 为选填设定，selectedMs 为录屏所选区间，selectedDeltaMs 为 B 减 A。experience 只表达手感。按 change、keep、pending 分组，只有 change 进入修改范围。不要从区间差值自动推导修改指令。

## 截图任务 · 位置与底色分别核对

首次选择「只改布局，保留配色」时，任务条目的 screenshotTargets.geometry 指向 A 的图像像素框，appearance 指向 B 的取样底色和保留范围。截图数值不直接等于 CSS 设置。复查时若 C 唯一配对，measuredC 记录 C 框和底色取样。scope 为 selectedChecksOnly 时，按 recheck.checks 中 decision 为 change 的属性执行，其他读数仅供参考。底色恢复应查 B 的原始样式。简短指令按同一组决定生成，适用于对方已有上下文的情况。

## 可选扩展 · 组合、多画板和重建草稿

- 一个标准交付文件仍使用一个固定视口，每页最多 6 个状态。多画板按页面分别生成交付文件。相同项目复用 projectId，pageId 每页唯一。状态或组件同名不能代替编号匹配。不得跨页猜测跳转。
- 矢量组件的 regions[].svg.trail 可记录由外到内的组合路径，每项含唯一 id 和 name，同组在当前画板中复用相同的名称与父级，最多 8 级。组合只表达编辑结构，组件各自保留原有的点击目标、框和确认状态。缺省路径按平铺组件读取。只有确认的组件进入标准交付。
- prototype-boards/1 为本地项目草稿，后缀 .boards.json。保存单个项目的所有页面、已确认和未确认项、底图和矢量内容，包括用户设置的跳转。不得作为实装导入。最多 12 个画面，合计 2400 万像素。使用「继续编辑原型」重新打开。撤销记录不会保存。
- B.implementation.json 使用 ui-delivery/1，type 为 implementation，evidence.kind 为 design-reconstruction。该标识代表设计重建草稿。允许在单页对照中作为 B 检查重建质量。项目验收和修复 C 须另外提供开发页面或运行快照。
- states[].components 与包根目录 components.json 包含组件 id、name、group、method、tag、source、rect、to，以及可读取的 text 和 style。rect 采用 CSS 像素。method 区分 native 原生组件、authored 人工重建、artwork 保留图形、slice 图片切片、region 仅标注。后三类只引用画面和已知的几何或动作，不能据此推断代码中的文字和样式。
- source/ 中每个状态附带独立 HTML 和 layout.css。公共样式在 style.css，原生组件按 data-ui-id 定位。交付包中的原型、静态源文件和重建稿均为生成时的独立副本。手改静态源码后须从开发版本重新交付。固定定位不能证明自适应、业务行为、真实性能与触控体验。

## 离线评审与意见回收

「导出评审页」输出独立的 design-review/1 阅读页。只有静态画面、组件清单与实测位置，不运行上传的页面。双侧坐标按该状态的 CSS 像素表示。每次导出产生新的 reportId。请把同一份评审页留作回收意见之用。

「下载意见文件」生成 design-feedback/1 JSON。核对 reportId、projectId、frames 中的 pageId、stateId 以及 items 的 id 和顺序后才能恢复。decision 允许“要改”“保留”“待确认”和空字符串，note 为不超过 500 个字符的备注。未标记或待确认的组件不应改动。仅恢复意见，不改变组件、项目通过状态或生产数据。JSON 不含截图，仍可能包含用户备注及界面用语。阅读这些内容时按评审数据处理。文字摘要只含有标记或备注的项目。

## 多尺寸运行快照与展示

- ui-delivery/1 的运行快照在 evidence 中允许添加 scrollY，缺省为 0。表示实际采集时窗口滚动的纵向 CSS 像素。位置读数仍相对于当时可见窗口。不同滚动位置请分别使用独立状态编号，设计目标也要提供相同区域。
- .snapshots.json 为 ui-snapshots/1。根层包括 projectId、version、shots。shots 放入 1 至 8 个单状态 ui-delivery/1 实装快照，项目和版本完全一致，evidence.kind 为 runtime-snapshot。按项目、页面、状态和视口匹配，禁止重复。初次导入走项目验收。替换新版 C 时还须验证原运行版 B、滚动位置和组件 ID。
- ui-layout-preview/1 是多尺寸展示页内的数据，保存已选布局、起始宽度、状态和跳转。它只用于查看，不作为原型或实装导入。多尺寸验收仍按每种视口交付原型及对应运行快照。

## 实装状态中的可选页面检查

新版采集器在 `states[].layout` 中保存 `format` 为 `ui-layout-check/1` 的检查结果。该对象可省略。缺失表示未采集。只在运行页面中计算，不从截图或已有矩形推断。

- `scope` 为 `registered` 表示当前画面可见登记组件，静态预览内部使用 `static`。整数 `checked` 为检查数量，最多 320。布尔值 `limited` 表示是否达到检查上限。
- `items` 最多 100 项，含 `key`、`name`、`detail`、布尔值 `soft` 和 `kind`。类型 `cut` 表示文字截断，`spill` 表示内容溢出，`cover` 表示组件遮挡。`soft` 用于提示可能有意设置的样式。
- `box` 按左、上、宽、高排列，单位为 CSS 像素，以当前视口左上角为原点，矩形仅含可见部分。已滚动画面不再叠加滚动距离。

报告只提供核对线索，不能据此推定通过验收或授权写回。旧文件与基础格式仍兼容。

## 列表与触控的兼容扩展

运行快照的 evidence.inner 为可选对象，包含字符串 box、target 和整数 top。外层滚动仍由 scrollY 记录。使用目标定位时保存实际距离。B 和 C 的页面距离、列表、内部距离与目标都应匹配。旧快照默认无列表。layout.items 新增 touch，表示可点击控件的短边小于 36 CSS 像素，作为体验提醒。design-feedback/1 的组件可带 voices 数组，逐条保留来源编号、决定和备注，最终决定仍由 decision 表达。

## P2 兼容说明

实装快照沿用 ui-delivery/1。双层纵向定位在 evidence.inner 中同时提供 outer 与 outerTop，分别为外层定位条件和下滚像素整数（0 至 100000）。保留内层 box、top、target。复查需核实各层及页面位置。旧版不识别外层时请用新版重新核对。验收清单 acceptance/1、自适应参数 layout-rules/1 和动效试演 HTML 均为独立交付物。
