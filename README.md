# Painel Magrass · Braço do Norte

Painel de **resultado real** das campanhas. Cruza o que a mídia entregou (Meta Ads API) com o que a clínica registrou (planilha de funil), calcula o ROAS real e dispara alertas pedindo o preenchimento que falta.

A tese: o ROAS do gerenciador mente, porque a venda fecha presencialmente. O número que importa só nasce quando o gasto da API encontra o faturamento da planilha.

## Como funciona

| Camada | Arquivo | Papel |
|---|---|---|
| Painel | `index.html` | Front estático. Carrega `/api/refresh` (ao vivo) e cai para `data/snapshot.json` se a API falhar. |
| Ponte ao vivo | `api/refresh.js` | Serverless Vercel. Puxa Meta Ads API + planilha (CSV export) e normaliza no schema do snapshot. |
| Verdade capturada | `data/snapshot.json` | Snapshot real de 13/06/2026 (Meta + planilha BN). Faz o painel funcionar sem deploy. |

O front e o snapshot usam **o mesmo schema**, então o painel renderiza idêntico online ou offline.

## Rodar local (sem deploy)

```bash
cd painel-magrass-bn
python3 -m http.server 8080      # ou: npx serve .
# abrir http://localhost:8080
```
Sem backend, ele usa `data/snapshot.json` (dados reais já capturados).

## Ligar ao vivo (Vercel)

```bash
npm i -g vercel
vercel            # primeiro deploy (preview)
```
Depois, em **Vercel → Settings → Environment Variables**, configure as chaves do `.env.example`:
`META_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID`, `SHEET_ID`, `SHEET_GID`.

Deploy de produção é via push (não rodar `vercel --prod` à mão).

## Acesso à planilha ao vivo

`api/refresh.js` lê a planilha por `export?format=csv`. Isso exige que a planilha esteja
compartilhada como **"qualquer pessoa com o link · leitor"**. Se ela for privada, o painel
continua mostrando a mídia ao vivo e usa o último funil do snapshot (marcado como `snapshot`
no canto superior). Para funil 100% ao vivo em planilha privada, trocar o fetch por Google
Sheets API com Service Account (1 chave a mais no `.env`).

## Dados deste snapshot (reais, 1–13 jun 2026)

- Investimento (API): **R$ 1.874,79** · 173 conversas · custo/conversa R$ 10,84 · CTR 0,94%
- Planilha: 228 leads no resumo, **0 comparecimentos, 0 vendas, R$ 0** → ROAS cego
- Discrepância de investimento: planilha R$ 1.166 vs gerenciador R$ 1.875
- Prova (unidade irmã SCS): mesmos ~R$ 1.400 → R$ 7.598 em vendas, ROAS 5,4x

## Identidade

Teal Magrass `#18AFAC` / `#127D7A` (extraído do site oficial). Tipografia Bricolage Grotesque + Inter + IBM Plex Mono. Diretrizes de design: skills `frontend-design`, `nyt-data-viz`, `web-design-guidelines`.
