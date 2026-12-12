package com.kavya.safevoice;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Deterministic identity-scrubbing engine. Detects identity leaks in a
 * complaint — contact details, names, relationship phrases, exact dates and
 * times, specific locations, small-team details — replaces them with
 * generalisations, explains every change, and scores identifiability risk
 * before and after.
 *
 * This is the fallback when Gemini is unavailable, and it is designed to
 * stand on its own for the demo: no API key required.
 */
@Service
public class RuleScrubber {

    public record Change(String type, String original, String replacement, String reason) {}

    public record ScrubResult(String scrubbedText, int riskBefore, int riskAfter,
                              List<Change> changes, String source) {}

    private record Rule(Pattern pattern, String type, String replacement, String reason, int weight) {}

    private static final Set<String> NAME_STOPLIST = Set.of(
            "Safe", "Voice", "SafeVoice", "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December",
            "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
            "Human", "Resources", "New", "Delhi", "Human Resources");

    private static final List<Rule> RULES = List.of(
            new Rule(Pattern.compile("[\\w.+-]+@[\\w-]+\\.[\\w.-]+"),
                    "EMAIL", "[email removed]",
                    "An email address identifies a person directly.", 30),
            new Rule(Pattern.compile("(?i)\\b(?:https?://|www\\.)\\S+"),
                    "URL", "[link removed]",
                    "Links can carry account or document identifiers.", 12),
            new Rule(Pattern.compile("\\+?\\d[\\d\\s-]{8,}\\d"),
                    "PHONE_OR_ID", "[number removed]",
                    "Phone and ID numbers identify a person directly.", 30),
            new Rule(Pattern.compile("(?i)\\b(?:emp(?:loyee)?\\s*(?:id|no|number)|id)\\s*[:#]?\\s*[A-Z0-9-]{3,}"),
                    "EMPLOYEE_ID", "[ID removed]",
                    "An employee ID points to exactly one person.", 30),
            new Rule(Pattern.compile("(?i)\\b(?:Mr|Mrs|Ms|Dr|Shri|Smt)\\.?\\s+[A-Z][a-z]+(?:\\s+[A-Z][a-z]+)?"),
                    "PERSON_NAME", "[name removed]",
                    "Naming a person narrows the story to people who know them.", 18),
            new Rule(Pattern.compile("(?i)\\bmy\\s+(manager|boss|team\\s*lead|supervisor|reporting\\s*manager|mentor|skip\\s*manager)\\b"),
                    "RELATIONSHIP", "a senior colleague",
                    "\"My manager\" tells readers exactly which team you sit in.", 14),
            new Rule(Pattern.compile("(?i)\\b(sir|ma'am|madam)\\b"),
                    "RELATIONSHIP", "the person concerned",
                    "Forms of address hint at hierarchy and who was present.", 6),
            new Rule(Pattern.compile("(?i)\\b\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}\\b"),
                    "EXACT_DATE", "recently",
                    "An exact date narrows the suspect pool to who was there that day.", 14),
            new Rule(Pattern.compile("(?i)\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\\s+\\d{4})?\\b"),
                    "EXACT_DATE", "recently",
                    "An exact date narrows the suspect pool to who was there that day.", 14),
            new Rule(Pattern.compile("(?i)\\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?\\b"),
                    "EXACT_DATE", "recently",
                    "An exact date narrows the suspect pool to who was there that day.", 14),
            new Rule(Pattern.compile("(?i)\\b\\d{1,2}:\\d{2}\\s*(?:am|pm)?\\b"),
                    "EXACT_TIME", "during work hours",
                    "An exact time can be matched against attendance and CCTV.", 10),
            new Rule(Pattern.compile("(?i)\\bonly\\s+\\d+\\s+(people|persons|members|employees|of us)\\b"),
                    "SMALL_TEAM", "small team",
                    "Small-team details shrink the suspect pool dramatically.", 18),
            new Rule(Pattern.compile("(?i)\\bteam\\s+of\\s+\\d+\\b"),
                    "SMALL_TEAM", "small team",
                    "Team size shrinks the suspect pool dramatically.", 14),
            new Rule(Pattern.compile("(?i)\\bthe\\s+only\\s+(woman|man|female|male|person|one|intern|fresher)\\b"),
                    "UNIQUE_ROLE", "one of the few people",
                    "\"The only ...\" can identify you in one phrase.", 22),
            new Rule(Pattern.compile("(?i)\\b\\d+(?:st|nd|rd|th)\\s+floor\\b"),
                    "LOCATION", "workplace",
                    "A specific floor narrows down where you sit.", 12),
            new Rule(Pattern.compile("(?i)\\broom\\s*(?:no\\.?|number)?\\s*\\d+\\b"),
                    "LOCATION", "[location removed]",
                    "A room number narrows down where you sit.", 12),
            new Rule(Pattern.compile("(?i)\\b[A-Z][a-z]+\\s+(branch|office|campus|plant|site)\\b"),
                    "LOCATION", "workplace",
                    "A named branch or office narrows down where you work.", 12)
    );

    private static final Pattern NAME_PAIR = Pattern.compile("\\b([A-Z][a-z]{2,})\\s+([A-Z][a-z]{2,})\\b");

    /** Analyse and scrub a complaint with rules only. */
    public ScrubResult scrub(String text) {
        String original = text == null ? "" : text;
        List<Change> changes = new ArrayList<>();
        int risk = 0;
        String scrubbed = original;

        for (Rule rule : RULES) {
            Matcher matcher = rule.pattern().matcher(scrubbed);
            StringBuffer sb = new StringBuffer();
            while (matcher.find()) {
                String found = matcher.group();
                changes.add(new Change(rule.type(), found, rule.replacement(), rule.reason()));
                risk += rule.weight();
                matcher.appendReplacement(sb, Matcher.quoteReplacement(rule.replacement()));
            }
            matcher.appendTail(sb);
            scrubbed = sb.toString();
        }

        // Capitalised name pairs (e.g. "Ramesh Kumar") that survived earlier rules.
        Matcher names = NAME_PAIR.matcher(scrubbed);
        StringBuffer sb = new StringBuffer();
        while (names.find()) {
            String first = names.group(1);
            String second = names.group(2);
            if (NAME_STOPLIST.contains(first) || NAME_STOPLIST.contains(second)
                    || isSentenceStart(scrubbed, names.start())) {
                names.appendReplacement(sb, Matcher.quoteReplacement(names.group()));
                continue;
            }
            changes.add(new Change("PERSON_NAME", names.group(), "[name removed]",
                    "Naming a person narrows the story to people who know them."));
            risk += 18;
            names.appendReplacement(sb, "[name removed]");
        }
        names.appendTail(sb);
        scrubbed = sb.toString();

        int riskBefore = Math.min(100, risk);
        int riskAfter = scoreResidual(scrubbed);
        return new ScrubResult(scrubbed.trim(), riskBefore, riskAfter, changes, "RULE");
    }

    /** Risk score of a text without modifying it (used for the after-score). */
    public int scoreResidual(String text) {
        if (text == null || text.isBlank()) return 0;
        int risk = 0;
        for (Rule rule : RULES) {
            Matcher matcher = rule.pattern().matcher(text);
            while (matcher.find()) {
                risk += rule.weight();
            }
        }
        Matcher names = NAME_PAIR.matcher(text);
        while (names.find()) {
            if (!NAME_STOPLIST.contains(names.group(1)) && !NAME_STOPLIST.contains(names.group(2))
                    && !isSentenceStart(text, names.start())) {
                risk += 18;
            }
        }
        return Math.min(100, risk);
    }

    private boolean isSentenceStart(String text, int index) {
        if (index == 0) return true;
        int i = index - 1;
        while (i >= 0 && Character.isWhitespace(text.charAt(i))) i--;
        return i < 0 || ".!?\n".indexOf(text.charAt(i)) >= 0;
    }
}
