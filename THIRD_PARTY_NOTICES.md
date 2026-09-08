# Third-party dictionary data notices

LexiScope's deployable bilingual dictionary seed combines the matching 2.0
packages `omw-en` and `omw-cmn` from Open Multilingual Wordnet. The project
stores the original source identifier for every sense so provenance remains
traceable.

## Princeton WordNet 3.0 / OMW English Wordnet 2.0

WordNet Release 3.0

This software and database is being provided to you, the LICENSEE, by
Princeton University under the following license. By obtaining, using and/or
copying this software and database, you agree that you have read, understood,
and will comply with these terms and conditions.

Permission to use, copy, modify and distribute this software and database and
its documentation for any purpose and without fee or royalty is hereby
granted, provided that you agree to comply with the following copyright notice
and statements, including the disclaimer, and that the same appear on ALL
copies of the software, database and documentation, including modifications
that you make for internal use or for distribution.

WordNet 3.0 Copyright 2006 by Princeton University. All rights reserved.

THIS SOFTWARE AND DATABASE IS PROVIDED "AS IS" AND PRINCETON UNIVERSITY MAKES
NO REPRESENTATIONS OR WARRANTIES, EXPRESS OR IMPLIED. BY WAY OF EXAMPLE, BUT
NOT LIMITATION, PRINCETON UNIVERSITY MAKES NO REPRESENTATIONS OR WARRANTIES OF
MERCHANTABILITY OR FITNESS FOR ANY PARTICULAR PURPOSE OR THAT THE USE OF THE
LICENSED SOFTWARE, DATABASE OR DOCUMENTATION WILL NOT INFRINGE ANY THIRD PARTY
PATENTS, COPYRIGHTS, TRADEMARKS OR OTHER RIGHTS.

The name of Princeton University or Princeton may not be used in advertising
or publicity pertaining to distribution of the software and/or database.
Title to copyright in this software, database and any associated documentation
shall at all times remain with Princeton University and LICENSEE agrees to
preserve same.

Source package: <https://github.com/omwn/omw-data>

## Chinese Open Wordnet 2.0

Copyright: 2013, 2014 Francis Bond, Shan Wang

This software and database is being provided to you, the LICENSEE under the
following license. By obtaining, using and/or copying this software and
database, you agree that you have read, understood, and will comply with these
terms and conditions.

Permission to use, copy, modify and distribute this software and database and
its documentation for any purpose and without fee or royalty is hereby
granted, provided that you agree to comply with the following copyright notice
and statements, including the disclaimer, and that the same appear on ALL
copies of the software, database and documentation, including modifications
that you make for internal use or for distribution.

Chinese Open Wordnet Copyright 2013, 2014 by Francis Bond and Shan Wang. All
rights reserved.

THIS SOFTWARE AND DATABASE IS PROVIDED "AS IS" AND WE MAKE NO REPRESENTATIONS
OR WARRANTIES, EXPRESS OR IMPLIED. BY WAY OF EXAMPLE, BUT NOT LIMITATION, WE
MAKE NO REPRESENTATIONS OR WARRANTIES OF MERCHANTABILITY OR FITNESS FOR ANY
PARTICULAR PURPOSE OR THAT THE USE OF THE LICENSED SOFTWARE, DATABASE OR
DOCUMENTATION WILL NOT INFRINGE ANY THIRD PARTY PATENTS, COPYRIGHTS, TRADEMARKS
OR OTHER RIGHTS.

Title to copyright in this software, database and any associated documentation
shall at all times remain with the copyright holders and LICENSEE agrees to
preserve same.

Source and citation: <https://bond-lab.github.io/cow/>

## FreeDict English-Chinese 2025.11.23

The fallback layer is derived from the FreeDict English-Chinese dictionary,
created by FreeDict/WikDict from Wiktionary data via DBnary. The source data is
licensed under the Creative Commons Attribution-ShareAlike 3.0 Unported
license.

LexiScope modifies the source by retaining only headwords missing from earlier
dictionary layers, removing entries without usable Chinese text or English
definitions, rejecting long-headword-to-single-character mappings that are
likely alignment errors, normalizing whitespace, limiting each entry to three
senses and each sense to two Chinese translations, and shortening very long
English definitions for interface use.

Source: <https://freedict.org/downloads/>

License: <https://creativecommons.org/licenses/by-sa/3.0/legalcode>

## ECDICT Computing Terms 2025

The computing fallback layer is derived from ECDICT, a downloadable
English-Chinese dictionary database. LexiScope imports only previously missing,
corpus-ranked lowercase headwords that contain an explicit `[计]` translation
and a usable English definition. Chinese translations are de-duplicated and
limited to four concise values. Reviewed database entries take priority over
this automatic fallback.

Source: <https://github.com/skywind3000/ECDICT>

MIT License

Copyright (c) 2025 Linwei

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Reviewed database terminology

LexiScope's concise database-specific senses are project-authored summaries
reviewed against the PostgreSQL glossary and ECDICT terminology. They are not
verbatim copies of the PostgreSQL documentation.

Reference: <https://www.postgresql.org/docs/current/glossary.html>
