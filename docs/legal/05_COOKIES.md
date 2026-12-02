# Zásady cookies a specifikace cookie lišty

> Návrh k právní revizi. Část A je text pro web, část B je zadání pro vývoj.

## Část A: Zásady cookies (text pro web)

### Co jsou cookies
Cookies jsou malé soubory, které web ukládá do vašeho zařízení. Používáme je i podobné technologie (pixely, local storage).

### Kategorie

| Kategorie | K čemu | Souhlas | Příklady |
|---|---|---|---|
| **Nezbytné** | Fungování košíku, rezervace vstupenek, přihlášení, zabezpečení, uložení vašeho nastavení cookies | Ne (§ 89 odst. 3 zák. č. 127/2005 Sb.) | session, CSRF token, `cookie_consent`, Stripe (prevence podvodů při platbě) |
| **Analytické** | Měření návštěvnosti a zdrojů návštěv (UTM, promotérské odkazy) pro zlepšení webu | **Ano** | first-party atribuční cookie `gt_attr` (30 dnů) **[OVĚŘIT: atribuce bez identifikace osoby by mohla být nezbytná; konzervativně se souhlasem]** |
| **Marketingové** | Měření účinnosti reklamy pořadatele na Facebooku a Instagramu, cílení reklamy | **Ano** | Meta Pixel (`_fbp`, `_fbc`), Meta Conversions API |

### Souhlas
Při první návštěvě vás požádáme o souhlas. Můžete přijmout vše, odmítnout vše nebo zvolit jednotlivé kategorie. Souhlas uchováváme 12 měsíců, pak se zeptáme znovu. Změnit ho můžete kdykoli odkazem **„Nastavení cookies"** v patičce.

### Kdo cookies nastavuje
Marketingové cookies a Conversions API patří **pořadateli akce**, jehož stránku navštěvujete, a společnosti Meta Platforms Ireland Ltd. Podrobnosti v [Zásadách zpracování osobních údajů](04_ZASADY_OU.md).

---

## Část B: Specifikace pro vývoj

### Lišta
- Zobrazí se při první návštěvě, **neblokuje** obsah stránky (ne „cookie wall"), ale je dobře viditelná.
- **První vrstva** obsahuje tři tlačítka **stejné velikosti a stejného vizuálního důrazu**: „Přijmout vše", „Odmítnout vše", „Nastavení". **Odmítnutí nesmí být schované, menší ani v jiné barvě.**
- Text první vrstvy (návrh):
  > Používáme nezbytné cookies, aby fungoval nákup vstupenek. S vaším souhlasem použijeme také analytické cookies a marketingové cookies pořadatele akce (Meta), abychom věděli, odkud přicházíte, a mohli měřit reklamu. [Zásady cookies]
- **Druhá vrstva** (Nastavení): přepínače pro Analytické a Marketingové, **ve výchozím stavu vypnuté**. Nezbytné jsou zapnuté a nejde je vypnout.
- Zavření lišty křížkem = odmítnutí nenezbytných.

### Chování
- **Před souhlasem se nenačte žádný nenezbytný skript.** Meta Pixel se vkládá až po souhlasu s marketingem.
- **Conversions API** se ze serveru posílá **jen u objednávek, kde byl v okamžiku nákupu udělen marketingový souhlas**. Stav souhlasu se ukládá k objednávce.
- Atribuce UTM/promotér: bez analytického souhlasu se zdroj uloží **jen do session** a k objednávce se zapíše pouze kód promotéra a `utm_source/campaign` bez dalších identifikátorů. **[OVĚŘIT s advokátem]**
- Uložení souhlasu: cookie `cookie_consent` (12 měsíců) + serverový záznam `consent_log` (anonymní ID, kategorie, verze textu lišty, čas, hash IP). Slouží jako důkaz souhlasu.
- Odvolání souhlasu: smazat cookies `_fbp`, `_fbc`, `gt_attr` a přestat načítat skripty, bez nutnosti obnovit stránku.
- Při změně textu nebo kategorií (nová verze) se lišta zobrazí znovu.
- Podpora signálu **Global Privacy Control**: pokud ho prohlížeč posílá, chovat se jako „Odmítnout vše" u marketingu. **[doporučeno]**

### Přístupnost
Lišta ovladatelná klávesnicí, fokus na první tlačítko, kontrast WCAG AA, čitelná pro čtečky obrazovky.
