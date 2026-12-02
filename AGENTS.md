<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Avoid CommonJS packages that require Node built-ins (e.g. jszip); they inject createRequire into the Worker runtime and crash every published page. Use ESM alternatives like fflate.
- Keep DDD parsing and lead-distribution calculations in the browser-safe lead-geography module, separate from rendering, so phone normalization and percentages can be tested without accessing private accounts.
