Project: Personal Question & Discussion Tracker

Initial Product Requirements – Version 1.0

1. Overview

Build a mobile-first Progressive Web App (PWA) for managing recurring group discussions based on a fixed set of questions imported from PDF documents.

The application replaces a manual iOS Notes workflow currently used to review two recurring PDFs, summarize their questions, and record discussion notes each week.

The goal is to provide a polished, app-like experience on iPhone, with easy question navigation, persistent historical answers, and completely local data storage.

This is a personal application. There is no need for collaboration, shared accounts, or multi-user functionality.

2. Technology & Architecture

Preferred stack:

* React
* TypeScript
* IndexedDB for persistent local storage
* Service Worker for offline functionality
* Progressive Web App (PWA)
* GitHub Pages for static hosting

Requirements:

* Installable through Safari’s “Add to Home Screen” functionality.
* Must work offline after the initial application load.
* No application backend or database server.
* No mandatory user accounts or authentication.
* All application data must remain on the user’s device by default.
* No discussion content or personal data should be committed to GitHub.

3. Core Data Model

The application should use four primary concepts.

Projects

A Project represents a collection of questions, typically imported from one PDF or associated with one recurring discussion topic.

Properties:

* Project name
* Description (optional)
* Creation date
* Associated questions

A user can create multiple projects.

Questions

Questions belong to a Project and persist independently of individual discussion sessions.

Properties:

* Question text
* Display order
* Optional section/category
* Source PDF (optional reference)

Questions should have stable IDs so historical answers remain associated with the correct question.

Sessions

A Session represents one occurrence of a recurring discussion.

Properties:

* Associated Project
* Session date
* Optional session title
* General session notes

A new Session should be easy to create each week.

Answers

Answers represent notes recorded for a specific question during a specific Session.

Properties:

* Associated Question
* Associated Session
* Answer/discussion notes
* Last modified timestamp

A question can have multiple historical answers, one for each session.

Answers should never overwrite previous sessions’ answers.

4. Primary User Workflow

Initial Setup

1. Create a Project.
2. Import its questions from a PDF.
3. Review and edit the imported questions.
4. Save the Project.

PDF import should extract text and identify individual questions where possible. The user must be able to manually correct the results before saving.

Weekly Usage

1. Open the application.
2. Select a Project.
3. Start a new Session.
4. Browse through the Project’s questions.
5. Record notes for each question.
6. Navigate between questions without losing entered information.
7. Finish the session and return to it later if needed.

The interface should make it easy to see which questions have been answered during the current session.

Historical Review

When viewing any question, the user should be able to access previous answers to that question.

Historical answers should display:

* Session date
* Session title, if provided
* Previously recorded notes

The most recent answer should appear first.

5. User Interface

The application should prioritize an iPhone-sized screen.

Suggested navigation:

Home

* List of Projects
* Create Project
* Recent Sessions

Project View

* Project details
* Question list
* Start New Session
* Browse previous sessions

Session View

* Session date/title
* Question navigation
* Current question
* Answer input
* Previous answers/history
* Session progress

Question View

* Full question text
* Current session’s answer
* Historical answers from previous sessions

Settings

* Backup/export
* Restore/import
* Application information

Design priorities:

* Clean, native-feeling mobile interface.
* Large, comfortable touch targets.
* Minimal navigation friction.
* Autosave notes.
* Easy movement between questions.
* Clear distinction between current notes and historical answers.

6. Local Storage & Backup

Local storage is the primary source of truth.

Implement:

* IndexedDB persistence.
* Versioned JSON export containing all projects, questions, sessions, and answers.
* JSON import with validation.
* Backup restoration.
* Protection against accidental overwriting of existing data.

The application must not require Google authentication or cloud connectivity.

7. Future Enhancement: Google Drive Backup

Keep backup functionality modular so Google Drive can be added later.

Potential implementation:

* Optional Google OAuth sign-in.
* Store backup files in Google’s private appDataFolder.
* Manual and automatic backups.
* Restore from an existing Drive backup.
* Display last successful backup timestamp.

This is explicitly outside the initial release scope.

8. Out of Scope

Do not implement:

* User registration.
* Shared projects.
* Collaboration or real-time synchronization.
* Cloud database.
* Subscription or payment functionality.
* Social features.
* Mandatory third-party integrations.

9. Initial Development Milestones

Milestone 1 – Foundation

* Project scaffolding.
* PWA configuration.
* IndexedDB data layer.
* Basic navigation.

Milestone 2 – Project & Question Management

* Create/edit/delete Projects.
* PDF question import.
* Manual question editing and ordering.

Milestone 3 – Sessions & Answers

* Create weekly Sessions.
* Question-by-question note entry.
* Autosave.
* Historical answer retrieval.

Milestone 4 – Backup & Offline Support

* JSON export/import.
* Offline functionality.
* Installation testing on iPhone.

Milestone 5 – Polish

* Mobile UI refinement.
* Error handling.
* Data integrity testing.
* Performance testing.

10. Definition of Done

The initial release is complete when the user can:

1. Install the application on an iPhone.
2. Create a Project.
3. Import questions from a PDF.
4. Start a new weekly Session.
5. Record notes against individual questions.
6. Return to previous Sessions.
7. See historical answers when revisiting a question.
8. Export and restore all application data.
9. Use the application without an internet connection after initial installation.

Guiding principle: This should feel like a purpose-built personal discussion journal, not a generic note-taking application or PDF reader.
