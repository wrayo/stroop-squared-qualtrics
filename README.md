# Stroop Squared for Qualtrics

A single-task build of the Stroop Squared attention control measure, packaged to
run inside a Qualtrics survey. It gives participants a 30 second practice block
followed by a 60 second timed block, then writes scores and trial-level data into
Qualtrics Embedded Data and advances the page.

Hosted assets are served from GitHub Pages at
https://wrayo.github.io/stroop-squared-qualtrics/

This is a reduced version of the three-task Squared battery in
[jspsych-squaredtasks](https://github.com/wrayo/jspsych-squaredtasks). The Flanker
and Simon tasks are not present here. Everything else about the Stroop task,
including the stimulus set, scoring, and per-trial output, is unchanged.

## Quick start

1. Import `Stroop_Squared_Demo.qsf` into Qualtrics. It arrives with the Survey
   Flow Embedded Data fields, the task question, and the JavaScript in place.
2. Publish the survey and test with the anonymous link, not only the editor
   preview. The editor preview does not always run the task.

To build the survey by hand instead, create a Text/Graphic question, paste
`squared-stroop-demo-question.html` into its HTML view and
`squared-stroop-demo-qualtrics.js` into its JavaScript editor, then declare the
14 Embedded Data fields listed below in Survey Flow, above the block holding the
question. Keep the task question on its own page. The wrapper calls
`clickNextButton()` when the task ends, so no separate completion question is
needed.

If you fork this repository, enable GitHub Pages on your fork and change
`siteBaseUrl` at the top of `squared-stroop-demo-qualtrics.js` to your own Pages
URL.

## What the participant sees

An instruction screen with a worked example, a practice block, a second
instruction screen, then the timed block. Each block opens with a three second
countdown and shows a draining time bar and a running score. Every trial gives
immediate correct or incorrect feedback for 500ms.

The task: match the **color** the top word is printed in to the **meaning** of one
of the two words below it. Both the top word's meaning and the response options'
colors are irrelevant, which is what makes it hard.

Scoring is correct `+1`, incorrect `-1`. Trials keep coming until the block timer
expires, so the number of trials completed varies by participant.

## Files

| File | What it is |
| --- | --- |
| `squared-stroop-demo.js` | The task. Loaded at runtime by Qualtrics. |
| `squared.css` | Task styling. Loaded at runtime. |
| `lib/jspsych-7.3.1/` | jsPsych core and the plugins this task uses. Loaded at runtime. |
| `squared-stroop-demo-qualtrics.js` | Paste into the Qualtrics question JavaScript editor. |
| `squared-stroop-demo-question.html` | Paste into that question's HTML view. |
| `Stroop_Squared_Demo.qsf` | Importable Qualtrics survey, already wired up. |
| `preview.html` | Standalone preview. Serve over a local web server, not `file://`. |
| `index.html` | Landing page for the Pages site. |

## Configuration

Edit the `taskConfig` object near the top of `squared-stroop-demo-qualtrics.js`.

| Key | Default | Meaning |
| --- | --- | --- |
| `practiceDurationMs` | `30000` | Practice block length |
| `mainDurationMs` | `60000` | Timed block length |
| `taskTitle` | `"Colors Task"` | Name shown to participants |
| `participantId` | `${e://Field/ResponseID}` | Written onto every trial row |
| `finishButtonLabel` | `"Continue"` | Label on the closing screen |
| `fullscreenMode` | `false` | Set `true` to run the task fullscreen |
| `includeTrialData` | `false` | Adds the raw jsPsych rows to the finish payload |

Block durations are read from this config and written into the on-screen
instruction text, so the wording cannot drift away from the actual timer. Change
`mainDurationMs` to 90000 and the instructions say 90 seconds on their own.

## Embedded Data fields

All 14 must be declared in Survey Flow. The QSF already does this. A field the
wrapper writes but Survey Flow does not declare is silently dropped by Qualtrics,
so if you add fields, add them in both places.

Summary fields:

| Field | Meaning |
| --- | --- |
| `squared_participant_id` | Echo of the configured participant ID |
| `squared_trial_count` | Total jsPsych rows, including instruction screens |
| `squared_stroop_score` | Final score on the timed block |
| `squared_stroop_meanrt` | Mean RT on the timed block, in ms |
| `squared_stroop_trials` | Completed trials in the timed block |
| `squared_practice_stroop_score` | Final score on the practice block |
| `squared_practice_stroop_meanrt` | Mean RT on the practice block |

Condition splits from the timed block. Condition 1 is fully congruent and
condition 4 is fully incongruent, so the difference between these two mean RTs is
the Stroop effect:

| Field | Meaning |
| --- | --- |
| `squared_stroop_congruent_meanrt` | Mean RT, fully congruent trials |
| `squared_stroop_incongruent_meanrt` | Mean RT, fully incongruent trials |
| `squared_stroop_congruent_score` | Correct minus incorrect, fully congruent |
| `squared_stroop_incongruent_score` | Correct minus incorrect, fully incongruent |

JSON fields, each a JSON string:

| Field | Meaning |
| --- | --- |
| `squared_summary_json` | All four conditions for both blocks |
| `squared_practice_stroop_json` | Per-trial rows, practice block |
| `squared_stroop_json` | Per-trial rows, timed block |

The trial JSON is trimmed to the core columns, but it can still be large. Check
your exported response sizes during piloting.

## Per-trial columns

Each object inside `squared_practice_stroop_json` and `squared_stroop_json`:

| Column | Meaning |
| --- | --- |
| `participant_id` | As configured |
| `task` | Always `stroop` here |
| `practice` | `1` practice, `0` timed |
| `trial_index` | jsPsych trial index |
| `time_elapsed` | ms since task start |
| `trial_recorded_at` | ISO 8601 timestamp |
| `block_trial_count` | Position within the block. `0` means the block timed out on this trial |
| `item` | Index into the 16 item stimulus set |
| `condition` | `1` fully congruent through `4` fully incongruent |
| `stim` | The word shown |
| `stimcolor` | The color it was printed in |
| `resp1`, `resp2` | Left and right option words |
| `resp1color`, `resp2color` | Colors those options were printed in |
| `response` | `0` left, `1` right |
| `correct_response` | `0` left, `1` right |
| `rt` | Reaction time in ms |
| `accuracy` | `0` incorrect, `1` correct |
| `score_after_trial` | Running score |
| `timeout` | `1` on the row where the block timer expired |

The `timeout = 1` row is the trial that was on screen when time ran out. It is
kept for completeness but does not count toward the score, and the summary
statistics exclude it.

## The four conditions

| Condition | Word meaning vs its color | Option colors vs their meanings |
| --- | --- | --- |
| 1 | congruent | congruent |
| 2 | congruent | incongruent |
| 3 | incongruent | congruent |
| 4 | incongruent | incongruent |

## Attribution and citation

The task is from
[squared_jspsych](https://github.com/vrtliceralde/squared_jspsych) by Van
Liceralde, implementing the measure from Burgoyne et al. (2023). This repository
provides only the Qualtrics wrapper, the hosting layer, and the reduction to a
single task. Questions about task design, stimuli, scoring, or the original
experimental implementation should go to the original authors.

If you use this task, please cite:

1. Burgoyne, A. P., Tsukahara, J. S., Mashburn, C. A., Pak, R., & Engle, R. W.
   (2023). Nature and measurement of attention control. *Journal of Experimental
   Psychology: General.* https://doi.org/10.1037/xge00014082

2. Liceralde, V. R. T., & Burgoyne, A. P. (2023). Squared tasks of attention
   control for jsPsych (Version 1.0.0) [Computer software].
   https://doi.org/10.5281/zenodo.8313315

3. Rayo, W. (2026). jsPsych Squared Tasks Embed into Qualtrics (Version 1.0.0)
   [workflow]. https://doi.org/10.5281/zenodo.19209170
