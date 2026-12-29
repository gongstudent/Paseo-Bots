# `mg-styles-15` 完整风格库（MIT 开源直引）

来源：[Vincentwei1021/mg-styles-15](https://github.com/Vincentwei1021/mg-styles-15)（MIT License，见 [LICENSE](LICENSE)）。

本目录已收拢全部 **15 套商业级 MG 风格配方（`prompts/`）与纯代码实现（`demos/`）**，总计仅 `2.7 MB`（已剔除原仓库的大体积 `videos/` 及 `*.png/*.jpg/*.wav/*.ply` 二进制素材）。

## 快速预览 15 套风格

因为部分原 demo 使用绝对路径 `/demos/.../film.js` 与 ES modules，需起一个本地静态服务：

```bash
python3 -m http.server -d templates/mg-styles-15 8090
```

然后浏览器打开 `http://localhost:8090/viewer.html`：
- 左侧一键切换全部 **15 套风格**
- 支持 **自动循环播放 / 暂停 / 拖动时间轴（0–10s）**，底层直接驱动每套作品原生的确定性 `window.renderAt(t)`
- 一键查看对应 `prompts/<id>.md` 的完整制作提示词配方

## 15 套风格清单

| ID | 中文风格 | Prompt 配方 | 纯代码可离线直跑 |
| --- | --- | --- | --- |
| `01-flat-vector` | 扁平矢量 | [01-flat-vector.md](prompts/01-flat-vector.md) | ✅ |
| `02-line-art` | 线条动画 | [02-line-art.md](prompts/02-line-art.md) | ✅ |
| `03-isometric` | 等轴 2.5D | [03-isometric.md](prompts/03-isometric.md) | ✅ |
| `04-3d-render` | 3D 渲染 | [04-3d-render.md](prompts/04-3d-render.md) | 需原仓库 `.ply` 模型 |
| `05-cel-boil` | 逐帧手绘（Line Boil） | [05-cel-boil.md](prompts/05-cel-boil.md) | 需原仓库纸纹 PNG |
| `06-collage` | 拼贴剪贴 | [06-collage.md](prompts/06-collage.md) | 需原仓库贴图/WAV |
| `07-liquid` | 液态流动 | [07-liquid.md](prompts/07-liquid.md) | ✅ |
| `08-morph` | 形变动画 | [08-morph.md](prompts/08-morph.md) | ✅ |
| `09-bauhaus` | 几何包豪斯 | [09-bauhaus.md](prompts/09-bauhaus.md) | ✅ |
| `10-synthwave` | 复古 Synthwave | [10-synthwave.md](prompts/10-synthwave.md) | ✅ |
| `12-aurora-glass` | 弥散渐变玻璃拟态 | [12-aurora-glass.md](prompts/12-aurora-glass.md) | ✅ |
| `18-hanazi` | 综艺花字（9:16） | [18-hanazi.md](prompts/18-hanazi.md) | 需原仓库实拍图 |
| `19-paperclip` | 贴纸科普 / 回形针风 | [19-paperclip.md](prompts/19-paperclip.md) | 需原仓库贴纸 PNG |
| `20-pixel` | 像素风 | [20-pixel.md](prompts/20-pixel.md) | ✅ |
| `22-hud` | 赛博朋克 HUD / FUI | [22-hud.md](prompts/22-hud.md) | ✅ |

## 与 Paseo 分段视频管线衔接

`mg-styles-15` 每套 demo 暴露的确定性渲染函数为 `window.renderAt(tSeconds)`。接入 Paseo 的 `window.__PASEO_TIMELINE__.seek(tMs)` 时只需一行桥接：

```js
window.__PASEO_TIMELINE__ = {
  seek(tMs) {
    return window.renderAt(Number(tMs) / 1000);
  },
};
```

参考原仓库评分标准与通用模板：[rubric.md](rubric.md) · [template.md](template.md) · [README.zh-CN.md](README.zh-CN.md)。
