# Moliya tizim

Jamoaning kirim va chiqimlarini yuritish uchun platforma.

- **Dashboard**: oylik kirim, chiqim, sof foyda, kassa qoldig'i, so'nggi 12 oy grafigi, kirim va chiqim yo'nalishlari, to'lov usullari bo'yicha hisobot
- **Kassa**: kundalik kirim va chiqimlarni izoh bilan kiritish, tahrirlash, o'chirish, oy va tur bo'yicha filtrlash
- **Sozlamalar**: kirim, chiqim va tranzaksiya turlarini qo'shish yoki olib tashlash, foydalanuvchilarni boshqarish, parolni o'zgartirish

Texnologiyalar: Next.js 16, Tailwind CSS, PostgreSQL. Jadvallar birinchi ishga tushishda avtomatik yaratiladi.

## Vercel'ga joylash

1. **Kodni GitHub'ga yuklang** (yangi private repo oching).
2. **vercel.com** saytiga GitHub orqali kiring va **Add New → Project** tugmasini bosib, shu repo'ni tanlang.
3. Deploy'dan oldin **Environment Variables** bo'limiga quyidagini qo'shing:
   - `AUTH_SECRET`: uzun tasodifiy matn. Uni https://generate-secret.vercel.app/32 orqali olish mumkin.
4. **Deploy** tugmasini bosing. Birinchi deploy ma'lumotlar bazasi yo'qligi sababli ochilmasligi mumkin, bu normal holat.
5. **Ma'lumotlar bazasini ulang:** loyiha sahifasida **Storage → Create Database → Neon (Postgres)** ni tanlang va bepul tarifni oling. Vercel `DATABASE_URL` ni avtomatik qo'shadi.
6. **Deployments → ⋯ → Redeploy** tugmasini bosing.
7. Saytni oching. Birinchi kirishda **"Birinchi sozlash"** sahifasi chiqadi, u yerda o'zingizga akkaunt yaratasiz. Sherigingizni keyin **Sozlamalar → Foydalanuvchilar** bo'limidan qo'shasiz.

> Eslatma: Vercel'ning bepul (Hobby) tarifi shaxsiy va notijorat foydalanish uchun mo'ljallangan.

## O'z kompyuteringizda ishga tushirish

```bash
npm install
cp .env.example .env.local   # ichidagi qiymatlarni to'ldiring
npm run dev
```

Keyin brauzerda http://localhost:3000 manzilini oching.
