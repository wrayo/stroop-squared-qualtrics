// Paste this into the Qualtrics question JavaScript editor.
// Stroop Squared only: 30 second practice block, 60 second timed block.

Qualtrics.SurveyEngine.addOnload(function () {
  var qthis = this;
  var q$ = window.jQuery || window.$;

  // Change this if you forked the repository to your own account.
  var siteBaseUrl = "https://wrayo.github.io/stroop-squared-qualtrics";
  var libBaseUrl = siteBaseUrl + "/lib/jspsych-7.3.1";

  var taskConfig = {
    displayElement: "display_stage",
    participantId: "${e://Field/ResponseID}",
    online: 1,
    practiceDurationMs: 30000,
    mainDurationMs: 60000,
    taskTitle: "Colors Task",
    fullscreenMode: false,
    finishButtonLabel: "Continue",
    includeTrialData: false
  };

  function valueOrBlank(value) {
    return value === null || value === undefined ? "" : String(value);
  }

  function updateStatus(messageHtml) {
    var statusNode = document.getElementById("squared-load-status");
    if (statusNode) {
      statusNode.innerHTML = messageHtml;
    }
  }

  function showFatalError(messageHtml, error) {
    if (window.console && typeof window.console.error === "function" && error) {
      window.console.error(error);
    }

    updateStatus(messageHtml);
  }

  function ensureStylesheet(href) {
    var existing = document.querySelector("link[data-squared-href='" + href + "']");
    var link;

    if (existing) {
      return;
    }

    link = document.createElement("link");
    link.rel = "stylesheet";
    link.type = "text/css";
    link.href = href;
    link.setAttribute("data-squared-href", href);
    document.head.appendChild(link);
  }

  function ensureDisplayStage() {
    if (!document.getElementById("display_stage_background")) {
      q$("<div id='display_stage_background'></div>").appendTo("body");
    }
    if (!document.getElementById("display_stage")) {
      q$("<div id='display_stage'></div>").appendTo("body");
    }
  }

  function cleanup() {
    if (!q$) {
      return;
    }

    q$("#display_stage").remove();
    q$("#display_stage_background").remove();
  }

  function loadScript(index, requiredResources) {
    q$.getScript(requiredResources[index])
      .done(function () {
        if ((index + 1) < requiredResources.length) {
          loadScript(index + 1, requiredResources);
        }
      })
      .fail(function () {
        showFatalError(
          "The Colors Task could not finish loading.<br>" +
          "Please let your instructor know."
        );
      });
  }

  try {
    if (!q$) {
      showFatalError(
        "The Qualtrics page libraries did not initialize correctly.<br>" +
        "Please let your instructor know."
      );
      return;
    }

    if (siteBaseUrl.indexOf("YOUR-GITHUB-USERNAME") !== -1) {
      updateStatus(
        "This question is not configured yet.<br>" +
        "Set <code>siteBaseUrl</code> in the Qualtrics JavaScript first."
      );
      return;
    }

    qthis.hideNextButton();
    ensureDisplayStage();
    ensureStylesheet(libBaseUrl + "/jspsych.css");
    ensureStylesheet(siteBaseUrl + "/squared.css");

    window.squaredTaskConfig = taskConfig;
    window.squaredTaskHooks = {
      onFinish: function (jsPsychInstance, payload) {
        var prefix = "squared_";
        var summary = payload.summary || {};
        var stroop = summary.stroop || {};
        var main = stroop.main || {};
        var practiceBlock = stroop.practice || {};
        var trialBlocks = payload.trial_data_blocks || {};

        function conditionValue(block, conditionKey, field) {
          var condition = block && block[conditionKey];
          return condition ? condition[field] : null;
        }

        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "participant_id", valueOrBlank(payload.participant_id));
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "trial_count", valueOrBlank(payload.trial_count));

        // Timed block
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "stroop_score", valueOrBlank(payload.total_scores && payload.total_scores.stroop));
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "stroop_meanrt", valueOrBlank(main.meanrt_final));
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "stroop_trials", valueOrBlank(main.completed_trial_count));

        // Practice block
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "practice_stroop_score", valueOrBlank(practiceBlock.score_final));
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "practice_stroop_meanrt", valueOrBlank(practiceBlock.meanrt_final));

        // Condition 1 is fully congruent and condition 4 is fully incongruent. Pulling these
        // into their own columns lets the class compare them without parsing the JSON.
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "stroop_congruent_meanrt", valueOrBlank(conditionValue(main, "condition_1", "mean_rt")));
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "stroop_incongruent_meanrt", valueOrBlank(conditionValue(main, "condition_4", "mean_rt")));
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "stroop_congruent_score", valueOrBlank(conditionValue(main, "condition_1", "score")));
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "stroop_incongruent_score", valueOrBlank(conditionValue(main, "condition_4", "score")));

        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "summary_json", JSON.stringify(summary));
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "practice_stroop_json", JSON.stringify(trialBlocks.practice_stroop || []));
        Qualtrics.SurveyEngine.setEmbeddedData(prefix + "stroop_json", JSON.stringify(trialBlocks.stroop || []));

        cleanup();
        qthis.clickNextButton();
      }
    };

    if (window.Qualtrics && (!window.frameElement || window.frameElement.id !== "mobile-preview-view")) {
      loadScript(0, [
        libBaseUrl + "/jspsych.js",
        libBaseUrl + "/plugin-html-button-response.js",
        libBaseUrl + "/plugin-html-keyboard-response.js",
        libBaseUrl + "/plugin-fullscreen.js",
        siteBaseUrl + "/squared-stroop-demo.js"
      ]);
    }
  } catch (error) {
    showFatalError(
      "The Colors Task could not start correctly.<br>" +
      "Please let your instructor know.",
      error
    );
  }
});

Qualtrics.SurveyEngine.addOnReady(function () {
});

Qualtrics.SurveyEngine.addOnUnload(function () {
  var q$ = window.jQuery || window.$;
  if (q$) {
    q$("#display_stage").remove();
    q$("#display_stage_background").remove();
  }
  delete window.squaredTaskConfig;
  delete window.squaredTaskHooks;
  delete window.squaredTaskLastRun;
});
