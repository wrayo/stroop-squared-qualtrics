////////////////////////////////////////////
// STROOP SQUARED - CLASSROOM DEMO BUILD  //
////////////////////////////////////////////

/*
Derived from qualtrics-v7/squared-v7-task.js, which in turn adapts the original
squared_jspsych bundle by Van Liceralde (jsPsych v7.3).

References:
Liceralde, V.R.T. & Burgoyne, A.P. Squared Tasks on jsPsych (Version 1.0) [Computer software].

Burgoyne, A.P., Tsukahara, J.S., Mashburn, C.A., Pak, R., Engle, R.W. (2023). Nature and
measurement of attention control. Journal of Experimental Psychology: General.

What is different from the full battery:
	- Stroop Squared only. The Flanker and Simon blocks are not present.
	- The main block defaults to 60 seconds instead of 90.
	- Block durations are read from squaredTaskConfig and written into the on-screen
	  instructions, so the text can never disagree with the actual timer.
	- No image stimuli, so no preload step and no .PNG assets are required.

The finish payload keeps the same shape as the full battery for the Stroop keys, so the
Qualtrics wrapper code is a trimmed version of the proven one rather than a rewrite.
*/

///////////////////////////////////////////
// DEFINE TIMELINE AND GENERAL VARIABLES //
///////////////////////////////////////////

var squaredTaskConfig = window.squaredTaskConfig || {};
var squaredTaskHooks = window.squaredTaskHooks || {};

function resolveDisplayElement(displayElement) {
	if (!displayElement) {
		return undefined;
	}

	if (typeof displayElement === "string") {
		return document.getElementById(displayElement) || displayElement;
	}

	return displayElement;
}

var jsPsych = initJsPsych({
	display_element: resolveDisplayElement(squaredTaskConfig.displayElement),
	on_finish: function() {
		var payload = buildExperimentPayload();
		window.squaredTaskLastRun = payload;

		if (typeof squaredTaskHooks.onFinish === "function") {
			squaredTaskHooks.onFinish(jsPsych, payload);
		}
	}
});

// Set the seed for reproducible runs. Uncomment to hold the trial order constant.
// jsPsych.randomization.setSeed('squaredtasks');

// Block durations. The demo default is a 30 second practice and a 60 second timed block.
var practice_duration = typeof squaredTaskConfig.practiceDurationMs === "number" ? squaredTaskConfig.practiceDurationMs : 30000;
var main_duration = typeof squaredTaskConfig.mainDurationMs === "number" ? squaredTaskConfig.mainDurationMs : 60000;

// Rendered into the instruction screens so the wording tracks the timers above.
function durationInSeconds(durationMs) {
	return Math.round(durationMs / 1000);
}

var practice_seconds = durationInSeconds(practice_duration);
var main_seconds = durationInSeconds(main_duration);

//general variables for use throughout the demo
var online = typeof squaredTaskConfig.online === "number" ? squaredTaskConfig.online : 1; // 0 = local, 1 = platform
var subject = squaredTaskConfig.participantId || null; // Subject ID
var total_stroop = 0; // track total Stroop score
var block_trial_count = 0;
var practice = 1; // Indicator of whether the trials being shown belong to the practice phase
var timeout = 0; // Indicator whether trial was responded to when the task timed out
var block_time_limit; // Placeholder for the timelimit for the block
var end_timer; // Holder for timeout of task
var block_start; // Placeholder for time when block started
var stay = 1; // Indicator of whether participant has indicated that they still want to read the instructions

var items_stroop = Array.from(Array(16).keys()); // Array from 0-15
var enable_local_save = squaredTaskConfig.enableLocalSave === true;
var prompt_for_participant_id = !subject && squaredTaskConfig.promptForParticipantId === true;
var use_fullscreen = squaredTaskConfig.fullscreenMode === true;
var finish_button_label = squaredTaskConfig.finishButtonLabel || "Continue";
var task_title = squaredTaskConfig.taskTitle || "Colors Task";

if (subject) {
	jsPsych.data.addProperties({
		participant_id: subject
	});
}

function setParticipantId(participantId) {
	subject = participantId;
	jsPsych.data.addProperties({
		participant_id: participantId
	});
}

// Function to countdown to 0
// setInterval calls the function in the first argument every interval in ms given in the second
function countdown(start, timelimit) {

	var timeleft_bar = document.getElementById("timeleft");
	var timeleft_width = (timelimit - (Date.now() - start))*100/timelimit;
	timeleft_bar.style.width = timeleft_width + "%";

	function shorten_timebar() {
		if (timeleft_width <= 0) {
			clearInterval(update_timeleft)
		} else {
			timeleft_width -= 10*100/timelimit // 10: time interval set in setInterval;
			timeleft_bar.style.width = timeleft_width + "%";
		}
	}

	var update_timeleft = setInterval(shorten_timebar, 10);
}

function getCompletedTrials(taskName, practiceFlag) {
	return jsPsych.data.get().filter({
		task: taskName,
		practice: practiceFlag,
		timeout: 0
	});
}

function getSafeScoreAfterTrial(taskName, practiceFlag) {
	var completedTrials = getCompletedTrials(taskName, practiceFlag);
	return completedTrials.count() ? completedTrials.last(1).values()[0].score_after_trial : null;
}

// Shared header showing the countdown bar and running score
function scoreHeader(score, spacerHeight) {
	return "<div style='font-size: 10pt; display: flex; align-items: center;'>Time left" +
		"<div id = 'countdownbar' style = 'margin: 0px 25px;'><div id = 'timeleft'></div></div>" +
		"<div style='align-self: baseline;'>Score<br><span style='font-size:27pt;'><b>" + score + "</b></span></div></div>" +
		"<div style='height: " + spacerHeight + "px;'></div>";
}

///////////////////////////////////////////
// INITIALIZE EXPERIMENT CONTEXT  /////////
///////////////////////////////////////////

var timeline = [];

var welcome = {
	type: jsPsychHtmlButtonResponse,
	stimulus: "<p style='font-size:25px;'><b>" + task_title + "</b></p>" +
			  "<p style='font-size:25px;'>Click on START to read the instructions.</p>",
	choices: ["START"]
}

//////////////////////////////////////////////
///////////////// STROOP /////////////////////
//////////////////////////////////////////////

// 1. Create object that has all the possible stimuli for the task (stimuli_stroop)
// 2. Create fixed random order of trials for practice and main phases of task (practice_stroop, main_stroop)
// 3. Create timeline objects
//		a. intro_stroop timeline
//			a1. instructions_stroop_1
//			a2. prepare_practice_stroop
//		b. threetwoone countdown
//		c. block_stroop_practice -> practice trials
//		d. premain_stroop timeline
//			d1. instructions_stroop_2
//			d2. prepare_main_stroop
//		e. threetwoone countdown
//		f. block_stroop_main -> timed block
//		g. conclusion_stroop -> reports final score to participant

// 1. Create object that has all the possible stimuli for the task (stimuli_stroop)
var stimuli_stroop = [
	{stim: "RED", stimcolor: "#ff0302", resp1: "BLUE", resp1color: "#0000FF", resp2: "RED", resp2color: "#ff0302", correct_response: 1, condition: 1},
	{stim: "RED", stimcolor: "#ff0302", resp1: "RED", resp1color: "#ff0302", resp2: "BLUE", resp2color: "#0000FF", correct_response: 0, condition: 1},
	{stim: "BLUE", stimcolor: "#0000FF", resp1: "BLUE", resp1color: "#0000FF", resp2: "RED", resp2color: "#ff0302", correct_response: 0, condition: 1},
	{stim: "BLUE", stimcolor: "#0000FF", resp1: "RED", resp1color: "#ff0302", resp2: "BLUE", resp2color: "#0000FF", correct_response: 1, condition: 1},
	{stim: "RED", stimcolor: "#ff0302", resp1: "RED", resp1color: "#0000FF", resp2: "BLUE", resp2color: "#ff0302", correct_response: 0, condition: 2},
	{stim: "RED", stimcolor: "#ff0302", resp1: "BLUE", resp1color: "#ff0302", resp2: "RED", resp2color: "#0000FF", correct_response: 1, condition: 2},
	{stim: "BLUE", stimcolor: "#0000FF", resp1: "RED", resp1color: "#0000FF", resp2: "BLUE", resp2color: "#ff0302", correct_response: 1, condition: 2},
	{stim: "BLUE", stimcolor: "#0000FF", resp1: "BLUE", resp1color: "#ff0302", resp2: "RED", resp2color: "#0000FF", correct_response: 0, condition: 2},
	{stim: "RED", stimcolor: "#0000FF", resp1: "BLUE", resp1color: "#0000FF", resp2: "RED", resp2color: "#ff0302", correct_response: 0, condition: 3},
	{stim: "RED", stimcolor: "#0000FF", resp1: "RED", resp1color: "#ff0302", resp2: "BLUE", resp2color: "#0000FF", correct_response: 1, condition: 3},
	{stim: "BLUE", stimcolor: "#ff0302", resp1: "BLUE", resp1color: "#0000FF", resp2: "RED", resp2color: "#ff0302", correct_response: 1, condition: 3},
	{stim: "BLUE", stimcolor: "#ff0302", resp1: "RED", resp1color: "#ff0302", resp2: "BLUE", resp2color: "#0000FF", correct_response: 0, condition: 3},
	{stim: "RED", stimcolor: "#0000FF", resp1: "RED", resp1color: "#0000FF", resp2: "BLUE", resp2color: "#ff0302", correct_response: 1, condition: 4},
	{stim: "RED", stimcolor: "#0000FF", resp1: "BLUE", resp1color: "#ff0302", resp2: "RED", resp2color: "#0000FF", correct_response: 0, condition: 4},
	{stim: "BLUE", stimcolor: "#ff0302", resp1: "RED", resp1color: "#0000FF", resp2: "BLUE", resp2color: "#ff0302", correct_response: 0, condition: 4},
	{stim: "BLUE", stimcolor: "#ff0302", resp1: "BLUE", resp1color: "#ff0302", resp2: "RED", resp2color: "#0000FF", correct_response: 1, condition: 4}
]

// 2. Create fixed random order of trials for practice and main phases of task
// Sampled well past what any participant can reach inside the block time limit.
var practice_stroop = jsPsych.randomization.sampleWithReplacement(items_stroop, 100);
var main_stroop = jsPsych.randomization.sampleWithReplacement(items_stroop, 500);

// Worked example shown on both instruction screens
var stroop_example = `<div style='height: 100px;'></div>
				<p style='font-size: 9pt;'>WORD IS IN BLUE COLOR</p>
				<span style='font-size: 54pt; font-weight: 1000; color: #0000FF;'>RED</span><p><br></p>
				<div><button class="choiceStyle" style="font-family: Open Sans; font-weight: 1000; color: #0000FF;"><div style="color: red; font-size: 34pt; font-weight: 200;">&#10008;</div>RED<div style="font-size: 9pt; color: white; font-weight: normal;">WRONG ANSWER<br>(Meaning does not match top word's color)</div></button><div class="space"></div>
				<button class="choiceStyle" style="font-family: Open Sans; font-weight: 1000; color: #ff0302;"><div style="color: #1ED760; font-size: 34pt; font-weight: 200;">&#10004;</div>BLUE<div style="font-size: 9pt; color: white; font-weight: normal;">RIGHT ANSWER<br>(Meaning matches top word's color)</div></button></div>`;

// 3a.1
var instructions_stroop_1 = {
	type: jsPsychHtmlButtonResponse,
	stimulus: `<p style='font-size: 15pt; text-align: left;'>See what color the top word is. Select that color from the two options below. DON'T<br>
				pay attention to what the top word says or the color of the two options below. It's<br>
				important to match the color of the top word with the meaning of the word below.<br>
				We will begin with a practice round. You will have ` + practice_seconds + ` seconds to earn as many<br>
				points as possible.</p>` + stroop_example,
	choices: ["Begin practice"],
	button_html: `<div style='height: 70px;'></div><button class="defaultButton">%choice%</button>`,
	on_finish: function(data) {
		data.task = "stroop";
	}
}

// 3a.2
var prepare_practice_stroop = {
	type: jsPsychHtmlButtonResponse,
	stimulus: function() {
		return scoreHeader(total_stroop, 150) + "<p style='font-size: 54pt; font-weight: 1000; color: black;'>_</p>";
	},
	choices: ["Review instructions again", "Start practice trials"],
	button_html: `<div style='height: 70px;'></div><button class="defaultButton">%choice%</button>`,
	on_finish: function(data) {
		stay = data.response == 0 ? 1 : 0;
		data.task = "stroop";
		practice = 1;
	}
}

// 3a
var intro_stroop = {
	timeline: [instructions_stroop_1, prepare_practice_stroop],
	on_timeline_start: function() {
		stay = 1;
		timeout = 0;
	},
	loop_function: function() {
		return stay;
	},
	on_timeline_end: function() {
		stay = 1;
	}
}

// 3b & 3e
var threetwoone = {
	timeline: [{
		type: jsPsychHtmlKeyboardResponse,
		stimulus: function() { return scoreHeader(0, 89) +
					"<p style='font-size: 120pt; font-weight: 1000;'>" + jsPsych.timelineVariable("num") + "</p>" },
		choices: "NO_KEYS",
		trial_duration: 1000
	}],
	timeline_variables: [{num: 3}, {num: 2}, {num: 1}]
}

// 3d.1
var instructions_stroop_2 = {
	type: jsPsychHtmlButtonResponse,
	stimulus: `<p style='font-size: 15pt; text-align: left;'>That's it for practice. Please review the instructions one last time. See what color the top<br>
				word is. Select that color from the two options below. DON'T pay attention to what<br>
				the top word says or the color of the two options below. It's important to match the<br>
				color of the top word with the meaning of the word below. You will have ` + main_seconds + ` seconds<br>
				to earn as many points as possible.</p>` + stroop_example,
	choices: ["I understand"],
	button_html: `<div style='height: 70px;'></div><button class="defaultButton">%choice%</button>`,
	on_finish: function(data) {
		data.task = "stroop";
	}
}

// 3d.2
var prepare_main_stroop = {
	type: jsPsychHtmlButtonResponse,
	stimulus: function() {
		return scoreHeader(total_stroop, 150) + "<p style='font-size: 54pt; font-weight: 1000; color: black;'>_</p>";
	},
	choices: ["Review instructions again", "Start task"],
	button_html: `<div style='height: 70px;'></div><button class="defaultButton">%choice%</button>`,
	on_finish: function(data) {
		stay = data.response == 0 ? 1 : 0;
		data.task = "stroop";
		practice = 0;
		clearTimeout(end_timer);
	}
}

// 3d
var premain_stroop = {
	timeline: [instructions_stroop_2, prepare_main_stroop],
	on_timeline_start: function() {
		total_stroop = 0;
		timeout = 0;
	},
	loop_function: function() {
		return stay;
	},
	on_timeline_end: function() {
		stay = 1;
	}
}

// Function to create display stimulus + countdown bar
var display_stroop = function(stimulus) {
	var stim = stimuli_stroop[stimulus].stim;
	var stimcolor = stimuli_stroop[stimulus].stimcolor;

	return "<div style='font-size: 10pt; position: relative; left: 5%; display: flex; align-items: center;'>Time left<div id = 'countdownbar' style = 'margin: 0px 25px;'><div id = 'timeleft'></div></div><div style='align-self: baseline;'>Score<br><span style='font-size:27pt;'><b>" + total_stroop + "</b></span></div></div><div style='height: 143px;'></div>" +
	"<span style='font-size: 54pt; font-weight: 1000; color: " + stimcolor + ";'>" + stim + "</span><p><br></p>"
}

// Function to create block of stroop trials
//		- stroop: Array containing the indices of stimuli_stroop to be referenced as nth trials for that block
var createStroopBlock = function(stroop) {
	var trial_stroop = {
		type: jsPsychHtmlButtonResponse,
		stimulus: function() { return display_stroop(stroop[block_trial_count]); },
		choices: function() { return [stimuli_stroop[stroop[block_trial_count]].resp1, stimuli_stroop[stroop[block_trial_count]].resp2]; },
		button_html: function() {
			var resp1color = stimuli_stroop[stroop[block_trial_count]].resp1color;
			var resp2color = stimuli_stroop[stroop[block_trial_count]].resp2color;

			var choice1 = '<button class="choiceStyle" style="font-family: Open Sans; font-weight: 1000; color: ' + resp1color + ';"><div style="color: black; font-size: 34pt; font-weight: 200;">_</div>%choice%</button>'
			var choice2 = '<button class="choiceStyle" style="font-family: Open Sans; font-weight: 1000; color: ' + resp2color + ';"><div style="color: black; font-size: 34pt; font-weight: 200;">_</div>%choice%</button>'

			return [choice1, choice2];
		},
		margin_horizontal: '53px',
		on_start: function() {
			// Set up timer if it's the first trial
			if (block_trial_count == 0) {
				block_time_limit = practice == 1 ? practice_duration : main_duration;
				block_start = Date.now();

				end_timer = setTimeout(function() {

					block_trial_count = 0;
					timeout = 1;

					// this function is all you need to end the current timeline
					jsPsych.endCurrentTimeline();

				}, block_time_limit);
			}
		},
		on_load: function() {
			countdown(block_start, block_time_limit);
		},
		on_finish: function(data) {
			data.trial_recorded_at = new Date().toISOString();
			data.block_trial_count = timeout == 1 ? block_trial_count : block_trial_count + 1;
			data.task = "stroop";
			data.practice = practice;
			data.item = stroop[block_trial_count];
			data.stim = stimuli_stroop[stroop[block_trial_count]].stim;
			data.stimcolor = stimuli_stroop[stroop[block_trial_count]].stimcolor == "#0000FF" ? "blue" : "red";
			data.resp1 = stimuli_stroop[stroop[block_trial_count]].resp1;
			data.resp1color = stimuli_stroop[stroop[block_trial_count]].resp1color == "#0000FF" ? "blue" : "red";
			data.resp2 = stimuli_stroop[stroop[block_trial_count]].resp2;
			data.resp2color = stimuli_stroop[stroop[block_trial_count]].resp2color == "#0000FF" ? "blue" : "red",
			data.correct_response = stimuli_stroop[stroop[block_trial_count]].correct_response;
			data.condition = stimuli_stroop[stroop[block_trial_count]].condition;
			data.accuracy = data.response == stimuli_stroop[stroop[block_trial_count]].correct_response ? 1 : 0;
			data.timeout = timeout;

			switch(timeout) {
				case 0:
					total_stroop = data.accuracy == 1 ? total_stroop + 1 : total_stroop - 1;
					break;
				case 1:
					total_stroop = total_stroop;
					break;
			}

			data.score_after_trial = total_stroop;
		}
	}

	var feedback_stroop = {
		type: jsPsychHtmlButtonResponse,
		stimulus: function() { return display_stroop(stroop[block_trial_count]); },
		choices: function() { return [stimuli_stroop[stroop[block_trial_count]].resp1, stimuli_stroop[stroop[block_trial_count]].resp2]; },
		button_html: function() {
			var resp1color = stimuli_stroop[stroop[block_trial_count]].resp1color;
			var resp2color = stimuli_stroop[stroop[block_trial_count]].resp2color;
			var resp = jsPsych.data.get().last(1).values()[0].response;
			var correct_response = jsPsych.data.get().last(1).values()[0].correct_response;

			switch (resp) {
				case 0:
					var feedback1 = correct_response == 0 ? '<div style="color: #1ED760; font-size: 34pt; font-weight: 200;">&#10004;</div>' : '<div style="color: red; font-size: 34pt; font-weight: 200;">&#10008;</div>';
					var feedback2 = '<div style="color: black; font-size: 34pt; font-weight: 200;">_</div>';
					break;
				case 1:
					var feedback1 = '<div style="color: black; font-size: 34pt; font-weight: 200;">_</div>';
					var feedback2 = correct_response == 1 ? '<div style="color: #1ED760; font-size: 34pt; font-weight: 200;">&#10004;</div>' : '<div style="color: red; font-size: 34pt; font-weight: 200;">&#10008;</div>';
					break;
			}

			var choice1 = '<button class="choiceStyle" style="font-family: Open Sans; font-weight: 1000; color: ' + resp1color + ';">' + feedback1 + '%choice%</button>'
			var choice2 = '<button class="choiceStyle" style="font-family: Open Sans; font-weight: 1000; color: ' + resp2color + ';">' + feedback2 + '%choice%</button>'

			return [choice1, choice2];
		},
		margin_horizontal: '53px',
		on_start: function() {
			block_trial_count++
		},
		on_load: function() {
			countdown(block_start, block_time_limit);
		},
		trial_duration: 500,
		response_ends_trial: false
	}

	var block_stroop = {
		timeline: [trial_stroop, feedback_stroop],
		loop_function: function() {
			return true;
		}
	}

	return block_stroop;
}

// 3c & 3f
var block_stroop_practice = createStroopBlock(practice_stroop);
var block_stroop_main = createStroopBlock(main_stroop);

// 3g
// Single closing screen. The full battery splits this into a per-task screen plus a
// battery-wide screen, but there is only one task here.
var conclusion_stroop = {
	type: jsPsychHtmlButtonResponse,
	stimulus: function() { return '<p style="font-size:25px;">You earned a total of ' + total_stroop + ' points on the ' + task_title + '.</p>' +
		'<p style="font-size:25px;">You are now finished with this task.</p>'; },
	choices: [finish_button_label],
	button_html: `<div style='height: 70px;'></div><button class="defaultButton">%choice%</button>`,
	on_start: function() {
		// Calculate the following metrics separately for practice trials and main trials, filtering out the trial where the block timed out:
		//     - score_final: final score of the participant at the end of the block
		//	   - meanrt_final: mean RT of all trials across the block (regardless of accuracy)
		//     - score_x: score of the participant for x condition calculated as correct - incorrect for trials in x condition, where x is as follows:
		//			1. fully congruent
		//			2. stim congruent resp incongruent
		//			3. stim incongruent resp congruent
		//          4. fully incongruent
		//	   - meanrt_x: mean RT of all trials for x condition (regardless of accuracy)

		jsPsych.data.get().filter({task: "stroop", practice: 1}).addToAll({
			score_final: getSafeScoreAfterTrial("stroop", 1),
			meanrt_final: jsPsych.data.get().filter({task: "stroop", practice: 1, timeout: 0}).select("rt").mean(),
			score_1: jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 1, accuracy: 1, timeout: 0}).select("accuracy").count() - jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 1, accuracy: 0, timeout: 0}).select("accuracy").count(),
			meanrt_1: jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 1, timeout: 0}).select("rt").mean(),
			score_2: jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 2, accuracy: 1, timeout: 0}).select("accuracy").count() - jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 2, accuracy: 0, timeout: 0}).select("accuracy").count(),
			meanrt_2: jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 2, timeout: 0}).select("rt").mean(),
			score_3: jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 3, accuracy: 1, timeout: 0}).select("accuracy").count() - jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 3, accuracy: 0, timeout: 0}).select("accuracy").count(),
			meanrt_3: jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 3, timeout: 0}).select("rt").mean(),
			score_4: jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 4, accuracy: 1, timeout: 0}).select("accuracy").count() - jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 4, accuracy: 0, timeout: 0}).select("accuracy").count(),
			meanrt_4: jsPsych.data.get().filter({task: "stroop", practice: 1, condition: 4, timeout: 0}).select("rt").mean()
		})

		jsPsych.data.get().filter({task: "stroop", practice: 0}).addToAll({
			score_final: getSafeScoreAfterTrial("stroop", 0),
			meanrt_final: jsPsych.data.get().filter({task: "stroop", practice: 0, timeout: 0}).select("rt").mean(),
			score_1: jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 1, accuracy: 1, timeout: 0}).select("accuracy").count() - jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 1, accuracy: 0, timeout: 0}).select("accuracy").count(),
			meanrt_1: jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 1, timeout: 0}).select("rt").mean(),
			score_2: jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 2, accuracy: 1, timeout: 0}).select("accuracy").count() - jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 2, accuracy: 0, timeout: 0}).select("accuracy").count(),
			meanrt_2: jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 2, timeout: 0}).select("rt").mean(),
			score_3: jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 3, accuracy: 1, timeout: 0}).select("accuracy").count() - jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 3, accuracy: 0, timeout: 0}).select("accuracy").count(),
			meanrt_3: jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 3, timeout: 0}).select("rt").mean(),
			score_4: jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 4, accuracy: 1, timeout: 0}).select("accuracy").count() - jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 4, accuracy: 0, timeout: 0}).select("accuracy").count(),
			meanrt_4: jsPsych.data.get().filter({task: "stroop", practice: 0, condition: 4, timeout: 0}).select("rt").mean()
		})

		if (enable_local_save && online == 0) {
			var filename = "data_squared-stroop_" + subject + ".csv";
			jsPsych.data.get().filter({task: "stroop"}).localSave('csv', filename);
		}
		clearTimeout(end_timer);
	}
}

// Put timeline together
var stroop_task = { timeline: [intro_stroop, threetwoone, block_stroop_practice, premain_stroop, threetwoone, block_stroop_main, conclusion_stroop] };

/////////////////////////////////////////
// FINALIZE EXPERIMENT CONTEXT  /////////
/////////////////////////////////////////

function safeMean(dataCollection, columnName) {
	if (dataCollection.count() === 0) {
		return null;
	}

	return dataCollection.select(columnName).mean();
}

function summarizeCondition(taskName, practiceFlag, conditionNumber) {
	var correctTrials = jsPsych.data.get().filter({
		task: taskName,
		practice: practiceFlag,
		condition: conditionNumber,
		accuracy: 1,
		timeout: 0
	});
	var incorrectTrials = jsPsych.data.get().filter({
		task: taskName,
		practice: practiceFlag,
		condition: conditionNumber,
		accuracy: 0,
		timeout: 0
	});
	var allTrials = jsPsych.data.get().filter({
		task: taskName,
		practice: practiceFlag,
		condition: conditionNumber,
		timeout: 0
	});

	return {
		score: correctTrials.count() - incorrectTrials.count(),
		mean_rt: safeMean(allTrials, "rt"),
		trial_count: allTrials.count()
	};
}

function summarizeTaskBlock(taskName, practiceFlag) {
	var completedTrials = jsPsych.data.get().filter({
		task: taskName,
		practice: practiceFlag,
		timeout: 0
	});
	var lastCompletedTrial = completedTrials.count() ? completedTrials.last(1).values()[0] : null;

	return {
		completed_trial_count: completedTrials.count(),
		score_final: lastCompletedTrial ? lastCompletedTrial.score_after_trial : null,
		meanrt_final: safeMean(completedTrials, "rt"),
		condition_1: summarizeCondition(taskName, practiceFlag, 1),
		condition_2: summarizeCondition(taskName, practiceFlag, 2),
		condition_3: summarizeCondition(taskName, practiceFlag, 3),
		condition_4: summarizeCondition(taskName, practiceFlag, 4)
	};
}

function compactTrialRecord(trial) {
	var compact = {
		participant_id: trial.participant_id || subject || null,
		task: trial.task || null,
		practice: trial.practice,
		trial_index: typeof trial.trial_index === "number" ? trial.trial_index : null,
		time_elapsed: typeof trial.time_elapsed === "number" ? trial.time_elapsed : null,
		trial_recorded_at: trial.trial_recorded_at || null,
		block_trial_count: typeof trial.block_trial_count === "number" ? trial.block_trial_count : null,
		item: typeof trial.item === "number" ? trial.item : null,
		condition: typeof trial.condition === "number" ? trial.condition : null,
		stim: trial.stim || null,
		response: typeof trial.response === "number" ? trial.response : null,
		rt: typeof trial.rt === "number" ? trial.rt : null,
		correct_response: typeof trial.correct_response === "number" ? trial.correct_response : null,
		accuracy: typeof trial.accuracy === "number" ? trial.accuracy : null,
		score_after_trial: typeof trial.score_after_trial === "number" ? trial.score_after_trial : null,
		timeout: typeof trial.timeout === "number" ? trial.timeout : null
	};

	if (trial.stimcolor) {
		compact.stimcolor = trial.stimcolor;
	}

	if (trial.resp1) {
		compact.resp1 = trial.resp1;
	}

	if (trial.resp1color) {
		compact.resp1color = trial.resp1color;
	}

	if (trial.resp2) {
		compact.resp2 = trial.resp2;
	}

	if (trial.resp2color) {
		compact.resp2color = trial.resp2color;
	}

	return compact;
}

function collectTrialBlock(taskName, practiceFlag) {
	return jsPsych.data.get().filter({
		task: taskName,
		practice: practiceFlag
	}).values().map(compactTrialRecord);
}

function buildExperimentPayload() {
	var payload = {
		participant_id: subject,
		online: online,
		trial_count: jsPsych.data.get().count(),
		practice_duration_ms: practice_duration,
		main_duration_ms: main_duration,
		total_scores: {
			stroop: total_stroop
		},
		summary: {
			stroop: {
				practice: summarizeTaskBlock("stroop", 1),
				main: summarizeTaskBlock("stroop", 0)
			}
		},
		trial_data_blocks: {
			practice_stroop: collectTrialBlock("stroop", 1),
			stroop: collectTrialBlock("stroop", 0)
		}
	};

	if (squaredTaskConfig.includeTrialData === true) {
		payload.all_data = jsPsych.data.get().values();
	}

	return payload;
}

// PUTTING IT ALL TOGETHER
// Trial objects are built inside these guards so the demo only needs the jsPsych plugins
// it actually uses. Loading plugin-survey-text and plugin-fullscreen is optional.
if (prompt_for_participant_id) {
	timeline.push({
		type: jsPsychSurveyText,
		questions: [
			{prompt: 'Please enter the participant ID:', required: true, name: 'participant_id'}
		],
		on_finish: function(data) {
			setParticipantId(data.response.participant_id);
		}
	});
}

timeline.push(welcome);

if (use_fullscreen) {
	timeline.push({
		type: jsPsychFullscreen,
		fullscreen_mode: true
	});
}

timeline.push(stroop_task);

if (use_fullscreen) {
	timeline.push({
		type: jsPsychFullscreen,
		fullscreen_mode: false,
		delay_after: 0
	});
}

jsPsych.run(timeline);
