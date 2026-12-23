# Offline name vocabulary

- English given names and diminutives: [carltonnorthern/nicknames](https://github.com/carltonnorthern/nicknames), pinned to revision `6f972fca7182db8c94cb29e0da66d8fcecb00cc1`.
- The source dataset uses [Apache License 2.0](LICENSE-nicknames.txt). Credit goes to Carlton Northern, Nick Crews and contributors, and the Old Dominion University Web Science and Digital Libraries Research Group.
- The application uses the derived lowercase list in `src/features/recognition/domain/vocabulary.ts`. The list combines both columns of the upstream nickname CSV with Ukrainian, Russian and Latin forms. The original CSV and preparation scripts are outside this distribution.
- This dataset is English-focused and is not comprehensive. Local forms supplement it. A vocabulary hit prevents automatic ignore; it does not establish a student's identity. Ambiguous diminutives always require review.
- No screenshots, roster data or user aliases are included in these public dataset files. Runtime lookups are entirely offline.
