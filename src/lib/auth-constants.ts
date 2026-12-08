/*Copyright 2026 Google LLC

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

/** Constants shared by server and browser code (no secrets here). */
export const SESSION_COOKIE = 'giga_session';
/** Readable by the browser (not a secret); only tells the UI to show "Sign out". */
export const SESSION_HINT_COOKIE = 'giga_auth';
export const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;
