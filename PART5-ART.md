# Part 5 原创动作素材

使用内置图像生成工具，以本项目 `sheets/rest.png` 为角色与画风参考；同时检视 `drowsy.png`、`sleep.png` 和 `idle_0.webp` 首帧。未引入新角色。

最终素材均在 `gemini-loop/sheets/`：`sleep_deep.png`、`edge_dock_left.png`、`edge_dock_right.png`、`edge_peek_left.png`、`edge_peek_right.png`。720×480 RGBA，统一脚底/坐姿基线 y=459，透明画布与现有精灵一致。`poses.json` 记录可见范围。

## 生成提示词组

各图共同约束：production 2D anime chibi desktop pet sprite; genuinely transparent RGBA background; exact reference character and rendering style; periwinkle blue hair with lavender-pink tips, twin side buns, cat ears, ahoge, fluffy tail; pink viewer-left eye and gold viewer-right eye; iridescent star clip on viewer-right; original navy/purple/white star sailor outfit, long white sleeves, white socks and violet shoes; delicate clean anime linework and luminous cel shading; full uncropped silhouette with transparent padding; no background, floor, furniture, text, icons, extra characters or props.

- 睡觉：a new sleepy curled-up seated pose, eyes peacefully closed, head gently tilted, hands tucked by cheek, knees together, tail curled beside feet; distinguish from standing with closed eyes.
- 左停靠：relaxed three-quarter pose angled toward viewer right; both hands clasp an imaginary vertical edge, one above the other; body mostly viewer-left of the hands; half-lidded eyes, slight head tilt.
- 右停靠：both hands on viewer-left of the torso, clasping an imaginary vertical edge; face and body extend viewer-right of the hands; half-lidded eyes; preserve pink-left/gold-right eyes and right-side star clip rather than mirroring identity details.
- 左探头：both hands hold an imaginary edge on viewer-left; head and shoulders extend viewer-right into the screen, wide curious heterochromatic eyes, cheerful smile and head tilt.
- 右探头：both hands hold an imaginary edge on viewer-right; head and shoulders extend viewer-left into the screen; preserve all asymmetric identity details.

停靠图另进行透明背景精修（remove all cloudy halo/background glow; preserve full character details）。按工单使用 Pillow 对透明低 alpha 杂点清理、等比缩放、基线对齐和 RGBA 导出。未对左右成品做整图镜像。深/浅棋盘格拼图已人工检视，透明边界和基线由自动测试复核。

## 边缘姿态修订

同样用内置图像生成工具重绘 `edge_dock_left.png`、`edge_peek_left.png`、`edge_dock_right.png`、`edge_peek_right.png`，新增 `edge_sleep_left.png`、`edge_sleep_right.png`。均在 `gemini-loop/sheets/`。本项目 `rest.png` 提供角色身份及画风，WallsPet 的 `edge_left/right.png` 和 `edge_left/right_peek.png` 提供构图参考。

提示词要点：

- 共用约束：transparent chibi desktop sprite, dusty periwinkle hair with purple pink tips, open pink left iris and gold right iris, right-side four-point hair clip, original violet-white star costume, soft clean cel shading, natural crop at the screen edge, no wall, rod, border, floor, or shadow.
- 静止：quiet hold with a tiny :3 smile and two curled hands on the crop side, head and body leaning into the visible screen.
- 探头：curious inward lean and wide eyes, one hand still at the crop and one raised as a paw greeting. Show more of the front of the outfit and both boots.
- 靠边睡眠：edit only the eyes and mouth of the approved dock sprite, softly closed eyes and a peaceful smile. Keep pose, hands, costume, and crop fixed.

导出时移除透明杂点，原比例缩到 351px 高，放入 720×480 PNG，基线为 y=459。左图裁切在 x=264，右图在 x=456，同侧的三种姿态共用裁切线。左右图单独绘制。全部六张已在深浅棋盘格上检查。

## 配色重绘

当前素材为按本项目 `rest.png` 定色的新绘六张立绘。WallsPet 的姿势参考采用灰度图。静止与睡眠立绘用于当前靠边行为，探头图与这一组素材一同保存。可见边界和点击蒙版已按新 PNG 的透明通道更新。

上一版的六张 PNG、`poses.json` 和 `hit-masks.json` 一并保存在 [旧版靠边素材](art/edge-poses-v1/)。
