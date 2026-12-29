# ADR 020 | Align the reviewed bank by teaching year

Approved for merge on 29 December 2026 against e714eb3. This includes the 210 additions scheduled for Daily on 30 December. Production deployment requires separate approval.

## Problem

The reviewed source records, Free Play map, static extraction and selector lists used different labels. Some prompts were filed by a word in the setting instead of the skill a learner needs. A question about attaching a poster to a web form belongs under Basic 6 Computing, Internet and Social Media, Using Online Forms. The older map called it Electronic Mail.

## Decision

Use one [teaching map](../../../backend-rust/src/reviewed_curriculum.json) for new selections. Resolve a question by its immutable ID and original reviewed class and subject. Require a recorded [decision](../../../backend-rust/src/curriculum_exceptions.json) for a cross-class transfer, subject transfer or hold. Absent IDs are unavailable for new selections. The live active flag and source-text checks still apply first. Keep question payloads and saved results intact.

The mapped class, subject, strand and sub-strand drive the reviewed manifest, practice, new downloads, Daily and new duels. Filters also enforce format availability and release dates. The source keys remain stable across APIs, stored sessions and progress. The UI expands the subject names. All subjects, reading, listening and calculations remain filters or activities. The selector covers the supported subset of the curriculum with reviewed items. A missing subject in this subset says nothing about its validity elsewhere.

Prefer the grade-specific teaching section when a general scope table or example conflicts. Follow the local curriculum document for each grade. Two untitled primary number sections use short descriptive titles. An earlier NaCCA PE edition supplies the Basic 4 tripod reference. The [source register](../../05-testing/NACCA_ALIGNMENT.json) includes these limits. Page references support the classification. They do not confer formal approval of a question or its key.

## Compatibility

Editing stored rows in place could change the inputs to existing challenge checks or invalidate reviewed content. Keeping independent selector lists would permit inconsistent placements. Instead the existing runtime join now supplies the effective scope. Classic selection retains its format filter. An unprefixed duel digest is verified against the source view. New duels use a v2 prefix and the mapped view. A missing or mismatched digest still fails. Saved results and already downloaded copies retain their original contents. The app can group history under the updated labels when calculating a new study plan.

The old release tests use the [frozen mapping](../../05-testing/CURRICULUM_AT_E714EB3.json) to verify each batch as first reviewed. Current SQL, coverage, assignments and scope checks run independently against the active mapping. Future catalogue changes need updated evidence and a review of the affected tests.

## Release considerations

The new map changes membership and topic balancing for future draws. Before deployment, refresh against main, check the mounted active catalogue, run before-and-after fixture checks and coordinate a single release at a UTC day boundary with the existing Daily dates intact. Avoid running two selection versions concurrently. Retain the new digest reader during any rollback while v2 duels are open. There is no database migration or installer in this change.
