# 动作纹理的离线渲染

正常使用时无需执行这里的命令。成品包中有 19 组动作，共 228 张 4K 透明帧和 228 张日常播放帧，运行时无需下载模型。下文介绍原有 18 组动作的重建流程。第 19 组「贴边探头」由 `tools/render-peek.cjs` 使用已重建的发呆帧生成。

## 素材与模型

以 V4 插件的 4 列 × 3 行 WebP 图集为输入，单格 362 × 362。请从 V4 归档的 Dafeiyu/assets 目录读取输入。已经增强的同名图集不应再次作为输入。本版按整帧处理，保持 V4 的分镜顺序与关节位置。

- [Real-ESRGAN 动画模型](https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-animevideov3.pth) 经过 SRVGG 网络做 4 倍重建。
- [Anime4K x2 S](https://github.com/bloc97/Anime4K/blob/master/glsl/Upscale/Anime4K_Upscale_CNN_x2_S.glsl) 细化重建结果，颜色分辨率达到 2896 × 2896。透明边缘由独立的蒙版处理。最后用三次插值输出 3840 × 3840 透明 WebP。模型可能会引入局部纹理差异。
- 两份 ONNX 已预先转换。需要重建模型时，将上游文件分别以 anime.pth 和 x2.glsl 保存到本目录，使用安装了 numpy 与 onnx 的 Python 3 运行 `python3 export_model.py`。转换器先检查 SHA-256，仅识别此版本的权重结构。许可见包内 vendor。

## Linux 编译示例

使用 C++17、ONNX Runtime C++ 开发包（API 21 或更高）及 libwebp。把 ORT 设为包含 include 和 lib 目录的开发包路径。下面的示例从当前目录重建发呆动作，输出到独立目录。

```sh
g++ -std=c++17 -O3 -I"$ORT/include" -L"$ORT/lib" render.cpp -lonnxruntime -lwebp -o render
LD_LIBRARY_PATH="$ORT/lib" ./render 2 "$V4_ASSETS/daze.webp" "$OUTPUT_DIR" 0 12
```

命令参数依次为推理线程数、原图集、输出目录、起始帧和结束帧（不含）。输出目录中 uhd 为 3840 方形帧，retina 为 724 方形帧。重复运行会跳过已存在的成对素材。

V1.0 直接使用单帧文件。将输出的 `retina/<动作>/01.webp` 到 `12.webp` 放到 `assets/frames/<动作>/`，将对应的 `uhd` 文件放到 `assets/uhd/<动作>/`。在插件根目录执行 `node tools/thumbnails.js`（需 ImageMagick 的 convert 命令，可用 IMAGEMAGICK 指定 magick），然后执行 `npm run build`。仅修改前端时无需重建素材。
