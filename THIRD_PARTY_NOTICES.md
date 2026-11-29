# Third-party notices

Dalliance includes material from others under their own licenses.

## Code from Dalliance's open-source releases

Dalliance was published under the Apache License 2.0 until October 2026. Versions released then stay under that license. Contributions made to it under that license remain under it, and are included here as the license allows:

- Varadaraj Borkar: drawing a line between cells, renaming a notebook from its name, the Python libraries pane, choosing a working folder, and dismissing the workspace notice (September 2026).

The license text is in [licenses/Apache-2.0.txt](licenses/Apache-2.0.txt).

## Fonts

Inter, JetBrains Mono and Source Serif 4, through Fontsource, under the SIL Open Font License 1.1.

The website also uses Manrope, through Google Fonts, and Geist Serif, through the `geist` package, (c) 2026 The Geist Project Authors, both under the SIL Open Font License 1.1. Its social card embeds Geist Serif Regular, converted from the package's WOFF2 to `apps/web/src/assets/fonts/GeistSerif-Regular.ttf`, under the same license.

## uv and Python

The desktop app ships [uv](https://github.com/astral-sh/uv), (c) Astral Software Inc., under the MIT License or the Apache License 2.0, at your option. On first launch uv downloads a standalone CPython build from [python-build-standalone](https://github.com/astral-sh/python-build-standalone) into the app's data folder; Python is under the Python Software Foundation License, and the libraries installed with it under their own licenses.

## Disposable email domains

`packages/backend/convex/disposableDomains.ts` holds the list from [disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains), dedicated to the public domain under CC0 1.0 Universal. The backend uses it to keep free credits off throwaway addresses.

## Model maker logos

The logos in `apps/desktop/src/assets/makers/` come from `@lobehub/icons-static-svg`, under the MIT License, (c) LobeHub. So do the model makers' marks on the website, from version 1.95.1: Claude, Gemini, OpenAI, Grok and Kimi in `apps/web/src/components/v2/ModelLogos.tsx`, and Qwen, Meta, Mistral, DeepSeek, Amazon Nova, Nvidia, MiniMax, Zhipu (GLM), Tencent Hunyuan and Fireworks in `apps/web/public/makers/`. The logos are trademarks of their owners.
