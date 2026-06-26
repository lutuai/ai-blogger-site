const QrCode = require("qrcode-reader");
const JimpPkg = require("jimp");
const QRCode = require("qrcode");

const Jimp = JimpPkg.Jimp || JimpPkg;
const input = "E:/workspace/codex_workspace/ai-blogger-personal-site-assets/wechat-qr.jpg";
const output = "E:/workspace/codex_workspace/ai-blogger-personal-site-assets/wechat-qr-clean.png";

Jimp.read(input)
  .then((img) => {
    const qr = new QrCode();
    qr.callback = async (err, value) => {
      if (err) {
        console.error(err);
        process.exit(1);
      }

      await QRCode.toFile(output, value.result, {
        errorCorrectionLevel: "M",
        margin: 2,
        width: 430,
        color: {
          dark: "#000000",
          light: "#ffffff",
        },
      });

      console.log(value.result);
      console.log(`generated ${output}`);
    };
    qr.decode(img.bitmap);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
