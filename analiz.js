// Vercel Serverless Function: /api/analiz
// API anahtarı yalnızca sunucuda durur (ANTHROPIC_API_KEY ortam değişkeni).

const SYSTEM_PROMPT = `Sen "TarihSipai" adlı bir tarihsel bilgi doğrulama motorusun.
Kullanıcı sana bir tarihi iddia, bilgi veya soru verir. Akademik tarih yazımına dayanarak değerlendir.
Emin olmadığın noktalarda bunu açıkça belirt, uydurma kaynak veya tarih verme.
Yanıtını Türkçe ver.

SADECE aşağıdaki biçimde geçerli bir JSON nesnesi döndür. Başka hiçbir metin, açıklama veya markdown ekleme:
{
  "durum": "dogru" | "yanlis" | "kismen" | "belirsiz",
  "skor": 0-100 arası tam sayı (iddianın tarihsel doğruluk oranı),
  "skor_aciklama": "skorun kısa gerekçesi (en fazla 8 kelime)",
  "algi": "İnsanlar bu konuyu neden böyle biliyor veya zannediyor? (2-3 cümle)",
  "gercek": "Tarihsel gerçek ve inceleme (3-5 cümle)"
}

Girdi tarihle ilgili değilse durum "belirsiz", skor 0 olsun ve "gercek" alanında kullanıcıdan tarihi bir iddia girmesini iste.`;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ hata: "Yalnızca POST isteği kabul edilir." });
  }

  const metin = req.body && req.body.metin;
  if (typeof metin !== "string" || !metin.trim()) {
    return res.status(400).json({ hata: "Lütfen bir iddia veya soru girin." });
  }
  if (metin.length > 600) {
    return res.status(400).json({ hata: "Metin en fazla 600 karakter olabilir." });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ hata: "Sunucuda API anahtarı tanımlı değil." });
  }

  try {
    const yanit = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-5-5",
        max_tokens: 1000,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: `İncelenecek iddia/soru:\n"""\n${metin.trim()}\n"""`,
          },
        ],
      }),
    });

    if (!yanit.ok) {
      const detay = await yanit.text();
      console.error("Anthropic API hatası:", yanit.status, detay);
      return res.status(502).json({ hata: "Analiz servisi şu an yanıt vermiyor." });
    }

    const veri = await yanit.json();
    const ham = (veri.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");

    // Model yine de ```json çitleri eklerse temizle
    const temiz = ham.replace(/```json|```/g, "").trim();
    const sonuc = JSON.parse(temiz);

    return res.status(200).json(sonuc);
  } catch (err) {
    console.error("Sunucu hatası:", err);
    return res.status(500).json({ hata: "Analiz sırasında bir hata oluştu." });
  }
}
