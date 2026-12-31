# MAU CUBE
## Master Project Specification
**Project Type:** Desktop Application  
**Primary Platform:** Windows  
**Secondary Platform:** Linux (where practical)  
**Document Status:** Initial Master Specification  
**Version:** 1.0

---

# 1. PROJECT OVERVIEW

## 1.1 Project Identity

**Application Name:** Mau Cube

Mau Cube is an interactive Rubik's Cube application designed to make solving, experimenting and learning feel more like playing a puzzle game than operating a conventional solving tool.

## 1.2 Vision

Mau Cube is an application designed to solve disarranged Rubik's Cubes using the Kociemba Two-Phase Algorithm and demonstrate the resulting solution to users, step by step.

Its purpose is to make the experience fascinating, interactive and educational.

Users should be able to:

- Solve cubes themselves.
- Ask the application to solve a cube.
- Create their own legal cube configurations.
- Explore predefined puzzles.
- Generate random scrambles.
- Watch a cube being solved through animated demonstrations.

The project prioritises a thoughtful user experience, functionality, learning and personal creativity.

It does not need to compete commercially with existing Rubik's Cube applications.

## 1.3 Core Principles

Mau Cube must follow these principles:

1. Functionality must take priority over unnecessary visual effects.
2. The application should feel like a puzzle game rather than a basic solving utility.
3. The interface must remain understandable and approachable.
4. The application should work offline.
5. Local data must remain independent of optional administrative reporting.
6. Features should be modular and maintainable.
7. New functionality must not unnecessarily complicate existing functionality.
8. The application must preserve the user's original configurations and distinguish them from subsequent progress.

---

# 2. APPLICATION PLATFORM AND TECHNOLOGY

## 2.1 Platform

Mau Cube will initially target:

- Windows as the primary platform.
- Linux as a secondary platform, provided compatibility does not introduce disproportionate development complexity.

The application will be distributed as a desktop application rather than requiring users to open a browser.

## 2.2 Proposed Technology Stack

The following architecture is recommended.

| Component | Technology | Responsibility |
|---|---|---|
| Desktop framework | Electron | Desktop application and operating-system integration |
| Frontend | React | User interface and component management |
| Programming language | TypeScript | Application logic and type safety |
| Styling | CSS | Interface appearance |
| 3D rendering | Three.js | Interactive cube visualisation |
| Local database | SQLite | Persistent application data |
| Cube solver | Kociemba Two-Phase | Solution calculation |
| Administrative reporting | Lightweight remote service | Optional usage reporting |

These technologies are proposed architectural decisions. Their final implementation must be validated during Phase 1.

## 2.3 Architecture Principles

The application should use a modular structure.

The following components should remain logically separated:

- Application interface.
- Cube engine.
- Cube validation.
- Solver engine.
- Puzzle management.
- Design management.
- Random scramble generation.
- Account management.
- Local database.
- Administrative reporting.

The 3D representation must always reflect the underlying mathematical cube state.

Visual rotation must never accidentally change the actual cube configuration.

The solver must operate on the mathematical state, not on visual approximations.

---

# 3. APPLICATION NAVIGATION

## 3.1 Main Sections

The application will contain three primary sections:

1. Own Design
2. Puzzles
3. Random Scramble

## 3.2 Navigation Layout

The home screen will use a sidebar-based navigation system.

The main screen will introduce the three primary sections.

The sidebar will allow users to navigate between sections without repeatedly returning to the home screen.

A separate Admin section will be available only to authorised administrators.

Exact sidebar dimensions, positioning, icons and behaviour will be determined during interface design.

---

# 4. OWN DESIGN

## 4.1 Purpose

Own Design allows users to create their own Rubik's Cube configurations by assigning colours to individual stickers.

## 4.2 Design Input Methods

Two input methods must be available.

### Method A: One Face at a Time

- Display one 3×3 face.
- Allow the user to assign colours to individual squares.
- Allow switching between the six faces.
- Preserve previously entered colours while navigating.

### Method B: Unfolded Cube Layout

Display all six faces in a traditional cube-net arrangement.

Each face contains nine selectable squares.

Users can assign colours directly through this layout.

## 4.3 Validation

The application must distinguish between:

**Incomplete configurations:**
The user has not finished assigning all required colours.

**Invalid configurations:**
The cube has been fully or sufficiently defined but cannot represent a physically legal Rubik's Cube state.

Validation must consider:

- Correct sticker colour counts.
- Fixed centre positions.
- Edge-piece legality.
- Corner-piece legality.
- Edge orientation.
- Corner orientation.
- Permutation parity.

When an invalid configuration is detected:

1. Explain the problem.
2. Identify the relevant issue where possible.
3. Prevent the solver from processing the invalid configuration.
4. Suggest possible corrections when feasible.

## 4.4 Saving Designs

Registered users can:

- Save designs permanently.
- Assign custom names.
- Reopen saved designs.
- Edit saved designs.
- Delete saved designs.

The saved design library will have a proposed limit of 12 designs.

The exact limit remains to be confirmed.

Editing an existing design replaces its previous configuration. It does not create a separate version.

## 4.5 Automatic Persistence

Work in progress must be automatically preserved.

If a user exits while creating a design, the application should retain the latest incomplete configuration.

Newer progress replaces older incomplete progress.

An explicit reset should discard current progress and restore the appropriate starting state.

## 4.6 Editing During an Active Solving Session

If a user attempts to edit a design after making moves during an active solving session, the application must ask how to proceed.

Two choices:

**Option A: Restore Original**

Discard the moves made during the current session and edit the original design.

**Option B: Use Current State**

Treat the current cube configuration as the new original design and edit it.

In either case:

- Previous solving history is discarded.
- The previous original configuration is no longer authoritative.
- The selected configuration becomes the new basis for editing.

This avoids unnecessary version-management complexity.

---

# 5. PUZZLES

## 5.1 Purpose

The Puzzles section contains predefined Rubik's Cube scrambles categorised by difficulty.

## 5.2 Difficulty Categories

Three categories:

- Easy
- Medium
- Hard

## 5.3 Predefined Configurations

Puzzles must be predefined and stored by the application.

They must not regenerate or change when a user exits and reopens them.

Each puzzle must retain its original configuration.

Each puzzle should contain:

- Unique identifier.
- Name.
- Difficulty category.
- Original cube configuration or scramble.
- Small visual preview.

## 5.4 Difficulty Classification

Move count must not be the primary measure of difficulty.

Different users have different solving abilities, and scramble length does not reliably represent puzzle difficulty.

The proposed approach is curated classification based on:

- Solving familiarity.
- Pattern recognition.
- Planning complexity.
- Intended learning progression.

The final classification methodology should remain simple and manageable.

## 5.5 User Progress

Original puzzle configurations must remain separate from user progress.

Users can:

- Solve manually.
- Request automatic solving.
- Exit an unfinished puzzle.
- Resume previously saved progress.
- Restore the original scramble.

When exiting an unfinished puzzle, registered users should have two choices:

1. Discard progress and restore the original scramble.
2. Save partial progress and resume later.

Even when partial progress is saved, the original puzzle must remain accessible.

Guest users cannot permanently save progress.

---

# 6. RANDOM SCRAMBLE

## 6.1 Purpose

Allows users to generate random Rubik's Cube scrambles.

## 6.2 Behaviour

- Generate a new scramble whenever requested.
- Do not assign difficulty categories.
- Allow trivial or challenging configurations.
- Allow manual solving.
- Allow automatic solving.
- Allow resetting to the original generated configuration.

Generating a new scramble replaces the current scramble unless the user explicitly saves it.

## 6.3 Persistence

Random scrambles are not automatically added to a permanent collection.

Users can explicitly save a scramble.

Saved random scrambles should support:

- Custom naming.
- Reopening.
- Editing.
- Deleting.

Their management should follow the same general principles as saved Own Design configurations.

---

# 7. SHARED INTERACTIVE CUBE ENGINE

All three primary sections must eventually use the same underlying cube engine.

The initial cube configuration differs between sections, but the interaction, visualisation and solving functionality should be shared.

## 7.1 Cube Representation

The application must maintain an accurate mathematical representation of the cube.

The visual 3D cube must always correspond to that representation.

## 7.2 View Rotation

Users can rotate the entire cube to inspect different faces.

View rotation:

- Changes the viewing angle.
- Does not change the actual cube state.
- Must remain independent of face-turn operations.

Mouse and keyboard support should be available.

## 7.3 Face Rotation

Users can rotate actual cube layers.

Face rotation changes the mathematical cube state.

Mouse-based interaction and keyboard controls must be supported.

## 7.4 Standard Notation

Support standard Rubik's Cube notation:

- U
- D
- L
- R
- F
- B

Inverse moves:

- U'
- D'
- L'
- R'
- F'
- B'

Double turns:

- U2
- D2
- L2
- R2
- F2
- B2

Exact keyboard mappings and mouse gestures will be defined during interface implementation.

---

# 8. SOLVER ENGINE

## 8.1 Algorithm

Mau Cube will use the Kociemba Two-Phase Algorithm.

Its purpose is to calculate efficient solutions for valid cube configurations.

Kociemba does not guarantee a globally shortest solution for every possible cube state. The application must not make that claim.

## 8.2 Solution Presentation

When the user selects Solve:

1. Validate the cube.
2. Calculate the solution.
3. Display the complete solution before playback.
4. Display the total number of moves.
5. Display the complete notation sequence.
6. Display the estimated solving duration.
7. Allow the user to choose how to view the solution.

The solution must be available before animated playback begins.

## 8.3 Solution Playback

Users must be able to:

- Advance one move.
- Go back one move.
- Play the entire solution.
- Pause playback.
- Resume playback.
- Change playback speed.
- Continue manually after pausing.

The cube must visibly animate each move.

This should be generated from the actual cube state and calculated move sequence, rather than using a prerecorded video.

## 8.4 Playback Speeds

Supported speeds:

| Playback speed |
|---|
| 0.5× |
| 1.0× |
| 1.5× |
| 2.0× |
| 2.5× |
| 3.0× |

Users should be able to adjust the speed during playback.

## 8.5 Move Explanations

Display standard notation alongside a simple explanation.

Examples:

- R: Rotate the right face clockwise.
- R': Rotate the right face counterclockwise.
- F2: Rotate the front face by 180 degrees.

The explanation must be understandable to users who are unfamiliar with notation.

## 8.6 Manual Interaction During Playback

If a user pauses and makes manual moves:

- The cube must reflect those moves.
- The previous calculated solution must no longer be treated as valid.
- The old solution can remain visible as a reference.
- If automatic solving is requested again, calculate a new solution using the current cube state.

The application must never blindly continue an outdated solution.

---

# 9. USER ACCOUNTS

## 9.1 Account Types

Two access types:

1. Guest.
2. Registered user.

## 9.2 Guest Access

Guests can:

- Access Puzzles.
- Access Random Scramble.
- Solve manually.
- Request automatic solving.
- Pause playback.
- Continue manually.
- Use interactive cube functionality.

Guests cannot:

- Create Own Design configurations.
- Permanently save scrambles.
- Save designs.
- Save partial progress.
- Use other features requiring persistent user storage.

Guest sessions are temporary.

## 9.3 Registered Accounts

Initial registration method:

- Username.
- Email address.
- Password.

Users can:

- Register.
- Log in.
- Log out.
- Access registered-user features.
- Save designs and scrambles.
- Preserve puzzle progress.

Google authentication and other external authentication providers are not part of the initial scope.

## 9.4 Account Storage

Accounts will initially be local to an individual installation.

A registration on one computer does not automatically create an account on another computer.

There is no initial cross-device synchronisation or cloud-based account recovery.

Passwords must be securely hashed and never stored in plaintext.

---

# 10. ADMINISTRATION

## 10.1 Administrative Access

The application must contain a dedicated Admin navigation section.

It must only be accessible to authorised administrators.

Administrative permissions must be enforced through application logic, not merely by hiding interface elements.

## 10.2 Local Administration

The administrator should be able to access local application accounts and data.

Proposed administrative capabilities:

- View registered local accounts.
- View account information.
- Disable accounts.
- Reactivate accounts.
- Delete accounts.
- Inspect locally available application data.
- Manage appropriate local data.

The exact dashboard layout and permissions will be finalised during the administration phase.

Passwords must never be accessible.

Destructive operations must require confirmation.

Administrative actions should be logged.

## 10.3 Administrative Reporting

Mau Cube will use Option A: activity monitoring.

A separate administrative reporting service may receive:

- Unique user identifier.
- Username where necessary.
- Registration date.
- Account status.
- App version.
- Puzzle attempts and completions.
- Number of scrambles generated.
- Solver sessions.
- Number of designs created.
- General feature usage.

The reporting service must not collect users' complete cube configurations, saved designs or solving history under this initial scope.

## 10.4 Offline Independence

Administrative reporting must never be required for normal application functionality.

If the application is offline:

- The application continues working.
- Reporting events can be queued locally.
- Reporting can resume when connectivity returns.

Reporting failure must never prevent the user from accessing the application.

Central reporting requires an online service and database. Hosting costs, free-tier limits and privacy disclosures must be considered before implementation.

User data should not be described as anonymous if it is associated with usernames or other identifying account information.

---

# 11. DATA MANAGEMENT

## 11.1 Local Storage

SQLite is the proposed primary local database.

It should store the information required for:

- Local accounts.
- Saved designs.
- Saved random scrambles.
- Puzzle progress.
- User preferences.
- Relevant application state.

## 11.2 Automatic Saving

Registered-user progress should be automatically saved every 60 seconds.

Important operations may also trigger immediate saves.

The application must not unnecessarily write large amounts of data to storage.

## 11.3 Interrupted Sessions

If the application closes unexpectedly:

- Restore the latest successfully saved state.
- Changes made after the last successful save may be lost.
- Avoid presenting unsaved progress as permanently preserved.

## 11.4 Backup and Recovery

A local backup and restoration mechanism is recommended.

The implementation should consider:

- Database integrity.
- Backup creation.
- Restoration.
- Handling corrupted or incomplete database files.

Exact backup frequency and retention policies will be determined during implementation.

---

# 12. VISUAL IDENTITY AND INTERFACE DESIGN

## 12.1 Overall Direction

The visual identity should combine:

- Sophisticated puzzle game.
- Modern technical workspace.

It must not resemble a generic AI dashboard.

## 12.2 Colour Palette

The application should use a dark but not pitch-black foundation.

The original six Rubik's Cube colours should be retained, with slightly muted tones.

The colours should not appear excessively bright, sparkling or neon-like.

Avoid excessive:

- Glowing effects.
- Neon accents.
- Futuristic gradients.
- Decorative visual effects.
- Generic AI-style interface patterns.

Graphite and charcoal are suitable background directions.

Exact colour values remain to be finalised.

## 12.3 Layout

The cube should be the dominant visual element without occupying the entire screen.

The interface must provide enough space for:

- Navigation.
- Cube interaction.
- Controls.
- Solution notation.
- Supporting information.

The overall experience should remain balanced and understandable rather than resembling an overcrowded command centre.

## 12.4 Accessibility

Accessibility must be considered throughout interface development.

Requirements include:

- Keyboard interaction.
- Clear controls.
- Readable interface elements.
- Understandable notation explanations.
- Consistent navigation.
- Appropriate visual distinction between controls and information.

---

# 13. ERROR HANDLING AND RELIABILITY

Mau Cube must be designed to prevent foreseeable errors and handle unexpected failures gracefully.

Requirements:

- Validate configurations before solving.
- Prevent invalid cube states from reaching the solver.
- Display understandable error messages.
- Avoid application crashes where possible.
- Preserve the last successfully saved data.
- Record relevant technical errors for debugging.
- Avoid collecting unnecessary personal information in error logs.

Testing must be performed throughout development.

No application can guarantee the complete absence of unexpected errors.

---

# 14. DEVELOPMENT ROADMAP

Development will be divided into nine controlled phases.

## Phase 1: Foundation and Architecture

Establish:

- Project structure.
- Desktop framework.
- Technology dependencies.
- Database architecture.
- Core application architecture.
- Development environment.
- Build and packaging process.

**Expected outcome:** A functioning desktop application foundation.

## Phase 2: Visual Interface and Navigation

Implement:

- Visual identity.
- Home screen.
- Sidebar.
- Main navigation.
- Core interface components.
- Initial layouts.

**Expected outcome:** A visually structured application with working navigation.

## Phase 3: Cube Engine and 3D Interactions

Implement:

- Mathematical cube representation.
- 3D rendering.
- View rotation.
- Face rotation.
- Mouse controls.
- Keyboard controls.
- State synchronisation.

**Expected outcome:** A functioning interactive Rubik's Cube.

## Phase 4: Solver Integration

Implement:

- Cube validation.
- Kociemba integration.
- Solution calculation.
- Notation presentation.
- Animated playback.
- Playback controls.
- Manual interaction during playback.

**Expected outcome:** A working solver integrated with the interactive cube.

## Phase 5: Own Design

Implement:

- Both design input methods.
- Colour assignment.
- Validation.
- Saving.
- Editing.
- Deleting.
- Automatic persistence.

**Expected outcome:** Complete custom cube creation functionality.

## Phase 6: Puzzles and Random Scramble

Implement:

- Predefined puzzles.
- Difficulty categories.
- Puzzle previews.
- Progress management.
- Random scramble generation.
- Saved random scrambles.
- Reset and restoration.

**Expected outcome:** Both sections fully functional.

## Phase 7: Accounts, Persistence and Administration

Implement:

- Registration.
- Login.
- Logout.
- Guest restrictions.
- Local account management.
- Automatic saving.
- Database management.
- Administrative navigation.

**Expected outcome:** A functioning account and local administration system.

## Phase 8: Administrative Reporting

Implement:

- Reporting service.
- Permitted usage data collection.
- Background reporting.
- Offline queue.
- Administrative access restrictions.

**Expected outcome:** Optional administrative reporting that does not affect core functionality.

## Phase 9: Testing, Refinement and Packaging

Perform:

- Functional testing.
- Cube-state validation.
- Solver accuracy testing.
- Interface testing.
- Database testing.
- Account permission testing.
- Offline testing.
- Performance testing.
- Windows packaging.
- Linux compatibility testing where practical.

**Expected outcome:** A stable, usable desktop application.

---

# 15. AI CODING AGENT INSTRUCTIONS

The AI coding agent must treat this document as the authoritative project specification.

## 15.1 Following Requirements

The agent must:

- Follow approved requirements.
- Preserve established functionality.
- Avoid unnecessary feature additions.
- Avoid changing major architectural decisions without approval.
- Explain important technical decisions.
- Identify assumptions and unresolved requirements.

## 15.2 Development Discipline

The agent must:

1. Explain the proposed implementation before major changes.
2. Work within the approved phase.
3. Keep the code organised and readable.
4. Use reusable components where appropriate.
5. Avoid unnecessary dependencies.
6. Test implemented functionality.
7. Report implementation results.
8. Identify limitations and outstanding issues.
9. Wait for approval before advancing through major phase checkpoints.

## 15.3 Documentation

The agent must maintain appropriate documentation covering:

- Project structure.
- Dependencies.
- Architecture.
- Database structure.
- Core functionality.
- Testing procedures.
- Build instructions.
- Known limitations.

## 15.4 Version Control

Use Git for version control.

Maintain meaningful checkpoints throughout development.

Major changes should be committed separately so that regressions can be identified and previous working states restored.

## 15.5 Testing

Testing must not be postponed until Phase 9.

Each phase must include appropriate testing before approval.

The agent must provide evidence of successful tests rather than simply claiming that functionality works.

---

# 16. OPEN DECISIONS

The following details remain unresolved and should be finalised when relevant:

| Item | Status |
|---|---|
| Exact saved-design limit: 10 or 12 | Undecided |
| Final colour HEX values | Undecided |
| Typography | Undecided |
| Exact mouse gestures | Undecided |
| Exact keyboard mappings | Undecided |
| Solver optimisation metric | Undecided |
| Solution duration estimation method | Undecided |
| Puzzle difficulty curation criteria | Proposed |
| Admin dashboard layout | Undecided |
| Remote reporting provider | Undecided |
| Reporting hosting costs and limits | Undecided |
| Backup frequency and retention | Undecided |
| Final Windows and Linux packaging details | Undecided |

These decisions must not be silently invented by the coding agent.

The agent may recommend solutions, explain trade-offs and request approval.

---

# 17. FINAL PROJECT DIRECTION

Mau Cube should be developed as a maintainable, modular desktop application with a strong focus on interactive cube functionality, educational solving and a carefully designed user experience.

The project should remain manageable throughout development.

The goal is not to introduce as many technologies or features as possible.

The goal is to build the application envisioned by its creator, with the necessary technical structure to make it reliable, functional and enjoyable.

**Mau Cube is a puzzle experience first, a solving tool second, and a personal creative project throughout.**