---
title: Home
description: The home of the plugin fixture.
image: /home-card.png
---

<p class="eyebrow">Fixture</p>

# Home

[Other](/other/)

The introduction of the fixture.

```markdown
An example.

# Home

## Example heading
```

The end of the introduction.

## Install

<div class="tabs">
  <div role="tablist">
    <button role="tab" id="tab-npm" aria-controls="panel-npm" aria-selected="true">npm</button>
    <button role="tab" id="tab-pnpm" aria-controls="panel-pnpm" aria-selected="false">pnpm</button>
  </div>
  <div role="tabpanel" id="panel-npm" aria-labelledby="tab-npm">
    <figure class="frame" data-language="sh">
      <figcaption><span>install.sh</span></figcaption>
      <pre><code>npm install vaporpress</code></pre>
      <button type="button">Copy</button>
    </figure>
  </div>
  <div role="tabpanel" id="panel-pnpm" hidden>
    <p>Run pnpm.</p>
    <figure>
      <pre><code class="language-ts">import { vaporpress } from "vaporpress/vite";</code></pre>
    </figure>
  </div>
</div>
