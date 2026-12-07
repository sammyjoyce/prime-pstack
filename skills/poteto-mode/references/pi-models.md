# Review models in Prime Agent

Read this before Arena or Interrogate delegation, including when Architect routes to Arena.
The injected role table overrides workflow defaults and preserves one seat per array entry, in order.
`inherit-parent` and `auto` keep their seats but omit `model=` and `thinking=` on `rlm.spawn`.
Without an explicit panel, Arena and Interrogate default to two parent-model samples.

Before launching, report each seat's effective `provider/modelId`, resolving inheritance against the current session model.
The injected role table lists configured selectors only for models this session can spawn; `await rlm.find_models(<query>)` returns the exact selectors that are available.
Use the spawn handle's `model` field to report the models that ran, especially after a fallback or when the parent is a virtual model.
Label repeated models as a same-model panel, not multi-model or cross-family review.
Different provider/model selectors alone do not prove different model families.
Same-model sampling can still be useful, but it does not supply cross-family blind spots.

Keep inheritance as the safe default.
Offer `/setup-pstack` for an opt-in diverse panel using confirmed available selectors, preferably from different model families.
Do not silently select another paid provider or add reviewers merely to increase diversity.

If a configured selector is unavailable or rejected, name the failed seat and the error without losing completed results.
Record rejected selectors and do not send them again in the same run.
Where the workflow allows a runner fallback, retry that seat on the parent model by omitting `model=` and `thinking=`, and report the reduced diversity.
For Arena runners and Interrogate adversaries, retain the requested seat count through allowed fallbacks, or report the missing seats explicitly.
If the operator required a specific model or model diversity, report that seat blocked instead of substituting.
Do not infer fallbacks from provider prefixes, and never write effort or speed suffixes into a model ID.
For the `thinking=` rules, read [Prime Agent delegation controls](pi-delegation.md).
A missing reviewer is not a completed reviewer.

## Arena cross-judge

The cross-judge pool supplies choices for one judge, not extra panel seats.
Try approved, available entries from a different model family than the parent's, in pool order.
`auto` and `inherit-parent` never judge, and a different `thinking=` level does not create a different family.
Do not fall back to the parent model or an unconfigured provider for this role.
If no eligible entry runs, or the parent's family cannot be verified, skip the judge and disclose the reason.
The parent still scores every candidate and picks the base in Phase D.
With the default inherited pool, there is no cross-family judge until the user configures one.
