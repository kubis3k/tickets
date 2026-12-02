# Právní rámec platformy — návrh k právní revizi

> **Stav:** pracovní návrh připravený jako podklad pro advokáta, ne jako hotové právní stanovisko. Místa označená **[OVĚŘIT]** a **[VOLBA]** vyžadují rozhodnutí nebo potvrzení advokáta.
> **Datum:** 27. 11. 2026
> **Placeholdery:** `[PROVOZOVATEL]` = nová s.r.o. provozující platformu (název, IČO, sídlo, spisová značka doplnit po založení).

---

## 1. Kdo je kdo

| Strana | Role | Právní postavení |
|---|---|---|
| **Provozovatel** (`[PROVOZOVATEL]`) | Provozuje platformu, zprostředkovává prodej vstupenek **jménem a na účet pořadatele** | Obchodní zástupce pořadatele (§ 2483 a násl. NOZ) s oprávněním uzavírat smlouvy jménem pořadatele · poskytovatel služby informační společnosti · provozovatel online tržiště (§ 1843 odst. 2 NOZ ve znění novely 374/2022 Sb.) **[OVĚŘIT kvalifikaci]** |
| **Pořadatel** (3Lwave/GEP, Northevents, partneři) | Pořádá akci, prodává vstup | Prodávající/poskytovatel služby vůči zákazníkovi, plátce/neplátce DPH, správce osobních údajů zákazníků své akce |
| **Zákazník** | Kupuje vstupenku | Spotřebitel (zpravidla) nebo podnikatel |
| **Promotér** | Šíří odkaz/kód, dostává odměnu | Smluvní vztah s pořadatelem, platforma jen počítá prodeje |
| **Stripe** | Platební služby | Poskytovatel platebních služeb pro pořadatele (connected account) a provozovatele (platform account) |

### Klíčový princip
**Smlouva o vstupence vzniká mezi zákazníkem a pořadatelem.** Provozovatel ji jen zprostředkuje a technicky zajistí. Odpovědnost za konání akce, její obsah a vrácení vstupného nese pořadatel.

---

## 2. Tok peněz a regulace platebních služeb

```
Zákazník ──platba kartou──► Stripe účet POŘADATELE (direct charge)
                                 │
                                 ├── application_fee ──► Stripe účet PROVOZOVATELE (provize)
                                 │
                                 └── payout po akci ──► bankovní účet POŘADATELE
```

- Provozovatel **nepřijímá ani nedrží peněžní prostředky zákazníků ani pořadatelů**. Platby přijímá přímo pořadatel prostřednictvím Stripe.
- Provizi strhává Stripe z platby automaticky na základě pokynu pořadatele daného ve smlouvě s provozovatelem (souhlas s `application_fee`).
- **Závěr:** provozovatel neposkytuje platební službu ve smyslu zákona č. 370/2017 Sb., o platebním styku. Není potřeba licence ani registrace u ČNB. **[OVĚŘIT]**
- Zpožděná výplata (payout po akci) je nastavení Stripe účtu pořadatele, které pořadatel ve smlouvě odsouhlasí. Peníze po celou dobu leží na jeho Stripe účtu.

---

## 3. Smluvní dokumenty

| # | Dokument | Mezi kým | Soubor |
|---|---|---|---|
| 1 | Obchodní podmínky prodeje vstupenek | Provozovatel + pořadatel ↔ zákazník | `01_VOP_ZAKAZNICI.md` |
| 2 | Rámcová smlouva o zprostředkování prodeje vstupenek | Provozovatel ↔ pořadatel | `02_SMLOUVA_PORADATEL.md` |
| 3 | Smlouva o zpracování osobních údajů (čl. 28 GDPR) | Pořadatel (správce) ↔ provozovatel (zpracovatel) | `03_SMLOUVA_ZPRACOVANI_OU.md` |
| 4 | Zásady zpracování osobních údajů | Informace pro zákazníky | `04_ZASADY_OU.md` |
| 5 | Zásady cookies + specifikace lišty | Informace pro návštěvníky | `05_COOKIES.md` |
| 6 | Podmínky promotérského programu | Pořadatel ↔ promotér | `06_PROMOTERI.md` |

---

## 4. Regulatorní mapa

| Oblast | Předpis | Co z toho plyne | Řešeno v |
|---|---|---|---|
| Spotřebitelské smlouvy na dálku | NOZ § 1810 a násl., § 1820 | Předsmluvní informace, potvrzení smlouvy na trvalém nosiči (e-mail + PDF) | VOP, aplikace §7 |
| **Odstoupení od smlouvy** | NOZ **§ 1837 písm. j)** | Spotřebitel **nemá** právo odstoupit do 14 dnů, protože jde o služby využití volného času k určitému datu. Musí být jasně uvedeno **před** uzavřením smlouvy | VOP čl. 6 |
| Tlačítko pro odstoupení (směrnice 2023/2673) | NOZ (novela) | Při výluce podle § 1837 j) se netýká. Pokud by pořadatel výjimečně odstoupení umožnil, je potřeba online funkce **[OVĚŘIT]** | — |
| Online tržiště | NOZ § 1843 odst. 2, § 1841 a násl. (novela 374/2022) | U každé akce zobrazit, kdo je pořadatel (název, IČO, sídlo), že je podnikatel a kdo odpovídá za plnění. Hlavní parametry řazení akcí | VOP čl. 2, aplikace §7 |
| Ochrana spotřebitele | zák. 634/1992 Sb. | Konečná cena vč. DPH a všech poplatků. Zákaz klamavých praktik (falešné „vyprodáno", falešný odpočet). Mimosoudní řešení sporů u ČOI | VOP čl. 11, aplikace §7 |
| Slevy | zák. 634/1992 Sb. § 12a | „Nejnižší cena za 30 dní" se u slevových akcí na služby **[OVĚŘIT]**. Cenové vlny = zdražení, ne sleva. Promo kódy pro konkrétní okruh osob nejsou plošné slevové oznámení | aplikace §7 |
| GDPR | nařízení 2016/679, zák. 110/2019 Sb. | Role správce/zpracovatele, informační povinnost, DPA, záznamy o činnostech, retenční lhůty | 03, 04 |
| Cookies | zák. 127/2005 Sb. § 89 odst. 3 | Opt-in pro všechny nenezbytné cookies a pixely. Odmítnutí stejně snadné jako souhlas | 05 |
| Obchodní sdělení (e-mail) | zák. 480/2004 Sb. § 7 | Marketing jen se souhlasem, nebo vlastním zákazníkům na podobné služby pořadatele (soft opt-in) s možností odhlášení v každém e-mailu | 04, aplikace §7 |
| DSA | nařízení 2022/2065 | Platforma hostuje obsah pořadatelů. Kontaktní místo, mechanismus nahlášení nezákonného obsahu (čl. 16), transparentnost v podmínkách. Mikro/malé podniky mají výjimky z části povinností online platforem | VOP čl. 13, aplikace §7 |
| DPH | zák. 235/2004 Sb. | Vstupné 12 % (pořadatel), provize 21 % (provozovatel). Daňové doklady za vstupenky vystavuje provozovatel **jménem pořadatele** na základě pověření (§ 26 odst. 2 ZDPH) **[OVĚŘIT]** | 02 čl. 7 |
| Evidence tržeb (EET 2.0) | zák. 180/2026 Sb., účinnost 1. 1. 2027 | Eviduje se jen **kontaktní** platba. Online prodej přes platební bránu evidenci nepodléhá. **Pozor:** box office (prodej na místě) by pořadateli evidenční povinnost založil | — (box office mimo v1) |
| Přístupnost | zák. 424/2023 Sb. | Mikropodniky (< 10 zaměstnanců a obrat/bilance ≤ 2 mil. €) jsou u služeb vyňaty. Přesto doporučeno WCAG 2.1 AA, protože partneři mohou být větší **[OVĚŘIT, zda povinnost nese provozovatel, nebo pořadatel]** | aplikace §7 |
| Platební služby | zák. 370/2017 Sb. | Neaplikuje se (viz §2) | 02 |

---

## 5. Hlavní rizika a jak je řešíme

| Riziko | Dopad | Opatření |
|---|---|---|
| Zrušení akce a pořadatel nemá na refundy | Zákazníci se obrací na provozovatele, reputační riziko | Payout až po akci (refundy jdou z nevyplaceného zůstatku). Ve smlouvě povinnost pořadatele doplatit chybějící částku. Provozovatel nemá povinnost vracet ze svého |
| Provozovatel považován za prodávajícího | Odpovědnost za plnění akce | Jasné označení pořadatele na stránce akce, ve VOP, na vstupence i na dokladu. Smlouva vzniká s pořadatelem |
| Meta Pixel/CAPI bez platného souhlasu | Pokuta od ÚOOÚ | Pixel i CAPI jen po souhlasu s marketingovými cookies. Pořadatel je správce, provozovatel zpracovatel |
| Promotér rozesílá spam nebo klamavou reklamu | Odpovědnost pořadatele/provozovatele | Podmínky promotérů se zákazem, okamžité zrušení odkazu, odměna propadá |
| Přeprodej lístků za vyšší cenu | Stížnosti zákazníků | Zákaz přeprodeje nad nominální hodnotu ve VOP. Oficiální převod v systému, který zneplatní starý QR |
| Neplatné daňové doklady | Dodatečná daň pořadateli | Pověření k vystavování dokladů ve smlouvě, pořadatel odpovídá za správnost údajů a sazby DPH |
| Únik osobních údajů | Pokuta, hlášení do 72 h | Bezpečnostní opatření v DPA, postup při incidentu, šifrování, minimalizace dat |

---

## 6. Rozhodnutí pro advokáta [VOLBA]

1. **Provize při zrušení akce:**
   (a) provize se nevrací nikdy,
   (b) **vrací se při zrušení z důvodu vyšší moci**, jinak ne *(navrženo)*,
   (c) vrací se vždy.
2. **Lhůta pro vrácení vstupného při zrušení akce:** 14 dnů *(navrženo)* / 30 dnů.
3. **Změna termínu:** vstupenka platí na nový termín a zákazník může do 14 dnů od oznámení požádat o vrácení *(navrženo)*.
4. **Podstatná změna programu** (zrušení hlavního účinkujícího): právo na vrácení vstupného *(navrženo)* / bez nároku.
5. **Opuštěný košík:** jedna připomínka na základě oprávněného zájmu (čl. 6 odst. 1 písm. f) GDPR) bez marketingového obsahu, druhá jen se souhlasem *(navrženo)* **[OVĚŘIT, ÚOOÚ k tomu nemá jasnou praxi]**.
6. **Rozhodné právo pro zahraniční partnery:** české, soud v místě sídla provozovatele.

---

## 7. Požadavky na aplikaci (pro vývojáře)

Tyto body musí aplikace splnit. Jsou to právní požadavky, ne doporučení.

**Stránka akce**
- [ ] Blok „Pořadatel": obchodní firma, IČO, sídlo, kontakt pořadatele a text „Smlouvu o vstupence uzavíráte s pořadatelem. [PROVOZOVATEL] prodej zprostředkovává."
- [ ] Ceny vždy konečné, vč. DPH a všech poplatků
- [ ] U akcí s `require_age_18`: „Akce je přístupná pouze osobám starším 18 let."
- [ ] Žádné klamavé prvky: „posledních X lístků" jen podle skutečné dostupnosti, žádné falešné odpočty
- [ ] Odkaz „Nahlásit nevhodný obsah" (DSA)

**Checkout**
- [ ] Před tlačítkem platby: souhrn (akce, datum, místo, kategorie, počet, cena celkem vč. DPH, pořadatel)
- [ ] Viditelný text: „Vstupenky nelze vrátit ani vyměnit, s výjimkou zrušení nebo podstatné změny akce. Právo na odstoupení od smlouvy do 14 dnů se podle § 1837 písm. j) občanského zákoníku neuplatní."
- [ ] Povinný checkbox: „Souhlasím s [obchodními podmínkami] a beru na vědomí [zásady zpracování osobních údajů]." (odkazy, nepředvyplněný)
- [ ] U `require_age_18` povinný checkbox: „Potvrzuji, že všem držitelům vstupenek bude v den akce alespoň 18 let." Ukládá se čas potvrzení
- [ ] **Nepovinný, nepředvyplněný** checkbox: „Chci dostávat novinky a nabídky od pořadatele [název] e-mailem." (souhlas se ukládá s časem, verzí textu a IP)
- [ ] Tlačítko platby s textem „Zaplatit" nebo „Objednat s povinností platby"
- [ ] U firemního nákupu pole IČO/DIČ → plný daňový doklad

**Po nákupu**
- [ ] Potvrzovací e-mail ihned: rekapitulace objednávky, VOP v PDF nebo trvalý odkaz na verzi platnou v čase nákupu, vstupenky, daňový doklad, kontakt pořadatele
- [ ] **Verzování VOP:** u objednávky se ukládá ID verze VOP a zásad, se kterými zákazník souhlasil

**E-maily**
- [ ] Transakční e-maily (vstupenky, změna akce, zrušení, převod) jsou bez marketingového obsahu
- [ ] Marketingové e-maily jen se souhlasem nebo soft opt-in pořadatele, vždy s odkazem na odhlášení jedním kliknutím a identifikací odesílatele
- [ ] Opuštěný košík: viz §6 bod 5

**Cookies a tracking**
- [ ] Cookie lišta podle `05_COOKIES.md`. Meta Pixel a CAPI se spouští **jen po souhlasu** s marketingovými cookies
- [ ] CAPI posílá jen hashované identifikátory, nikdy jméno nebo e-mail v čitelné podobě

**Zákaznický účet a data**
- [ ] V účtu: stažení dat (export JSON/CSV), smazání účtu, odvolání marketingových souhlasů
- [ ] Retenční lhůty podle `04_ZASADY_OU.md` čl. 6 implementované automatickým mazáním nebo anonymizací (cron)
- [ ] Audit log přístupů k osobním údajům v adminu

**Patička webu**
- [ ] Identifikace provozovatele (firma, IČO, sídlo, zápis v OR, kontakt), odkazy na VOP, zásady OÚ, cookies, nastavení cookies, nahlášení obsahu

**Admin pořadatele**
- [ ] Před první akcí elektronické přijetí rámcové smlouvy a DPA (ukládá se verze, čas, uživatel)
- [ ] Stripe onboarding obsahuje souhlas se Stripe Connected Account Agreement
- [ ] Pořadatel u akce potvrzuje sazbu DPH a správnost fakturačních údajů
