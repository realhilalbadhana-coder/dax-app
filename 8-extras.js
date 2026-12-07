// DAX: small public endpoints: app version, crash reports, image generation.
const LIM = require('./lim');
const VERSION = { versionCode: 90, versionName: '5.9.35-native', apkUrl: 'https://github.com/realhilalbadhana-coder/dax-app/releases/download/v5.9.35-native/DAX-native-5.9.35.apk' };
const CONN_META = JSON.stringify({"version":1,"groups":[{"title":"Developer tools","keys":["replit","floot","github","gitlab","bitbucket","vercel","netlify","render","cloudflare","sentry","huggingface"]},{"title":"Work and notes","keys":["notion","trello","asana","linear","jira","clickup","monday","todoist","airtable","miro","raindrop","dropbox"]},{"title":"Chat","keys":["slack","telegram","discord"]},{"title":"Design","keys":["figma","canva"]},{"title":"Payments","keys":["stripe"]},{"title":"Calendar","keys":["ics"]},{"title":"Email & marketing","keys":["brevo"]},{"title":"Productivity","keys":["toggl","bitly","gtasks","ticktick","calendly","zoom","box"]},{"title":"Writing","keys":["devtoaccount","wordpresscom"]},{"title":"Databases","keys":["supabase","neon"]},{"title":"Domains","keys":["cfapi"]},{"title":"Google","keys":["gcontacts","youtube"]},{"title":"Marketing and CRM","keys":["vidiq","mailchimp","hubspot","typeform","webflow"]},{"title":"Media and fitness","keys":["spotify","twitch","strava","fitbit"]}],"plugins":{"wikipedia":{"n":"Wikipedia","short":"Wikipedia","d":"Search encyclopedia articles","site":"https://www.wikipedia.org","p":"Search encyclopedia articles. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Search encyclopedia articles","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Wikipedia to search encyclopedia articles","Use Wikipedia to read-only, no account needed"],"read":["Search encyclopedia articles","Read-only, no account needed"],"write":[],"logo":"/20-ic-wikipedia.png"},"openlibrary":{"n":"Open Library","short":"Open Library","d":"Find books and authors","site":"https://openlibrary.org","p":"Find books and authors. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Find books and authors","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Open Library to find books and authors","Use Open Library to read-only, no account needed"],"read":["Read-only, no account needed"],"write":["Find books and authors"],"logo":"/20-ic-openlibrary.png"},"crossref":{"n":"Crossref","short":"Crossref","d":"Find research papers and DOIs","site":"https://www.crossref.org","p":"Find research papers and DOIs. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Find research papers and DOIs","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Crossref to find research papers and DOIs","Use Crossref to read-only, no account needed"],"read":["Read-only, no account needed"],"write":["Find research papers and DOIs"],"logo":"/20-ic-crossref.png"},"arxiv":{"n":"arXiv","short":"arXiv","d":"Search research preprints","site":"https://arxiv.org","p":"Search research preprints. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Search research preprints","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use arXiv to search research preprints","Use arXiv to read-only, no account needed"],"read":["Search research preprints","Read-only, no account needed"],"write":[],"logo":"/20-ic-arxiv.png"},"frankfurter":{"n":"Currency rates","short":"Currency rates","d":"Reference exchange rates, not live quotes","site":"https://frankfurter.dev","p":"Reference exchange rates, not live quotes. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Reference exchange rates, not live quotes","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Currency rates to reference exchange rates, not live quotes","Use Currency rates to read-only, no account needed"],"read":["Read-only, no account needed"],"write":["Reference exchange rates, not live quotes"],"logo":"/20-ic-frankfurter.png"},"hackernews":{"n":"Hacker News","short":"Hacker News","d":"Read top technology stories","site":"https://news.ycombinator.com","p":"Read top technology stories. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Read top technology stories","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Hacker News to read top technology stories","Use Hacker News to read-only, no account needed"],"read":["Read top technology stories","Read-only, no account needed"],"write":[],"logo":"/20-ic-hackernews.png"},"devto":{"n":"Dev.to","short":"Dev.to","d":"Read top programming articles","site":"https://dev.to","p":"Read top programming articles. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Read top programming articles","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Dev.to to read top programming articles","Use Dev.to to read-only, no account needed"],"read":["Read top programming articles","Read-only, no account needed"],"write":[],"logo":"/20-ic-devto.png"},"tvmaze":{"n":"TV shows","short":"TV shows","d":"Search TV shows and see their status","site":"https://www.tvmaze.com","p":"Search TV shows and see their status. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Search TV shows and see their status","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use TV shows to search TV shows and see their status","Use TV shows to read-only, no account needed"],"read":["Search TV shows and see their status","Read-only, no account needed"],"write":[],"logo":"/20-ic-tvmaze.png"},"launches":{"n":"Space launches","short":"Space launches","d":"Upcoming rocket launches worldwide","site":"https://thespacedevs.com","p":"Upcoming rocket launches worldwide. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Upcoming rocket launches worldwide","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Space launches to upcoming rocket launches worldwide","Use Space launches to read-only, no account needed"],"read":["Read-only, no account needed"],"write":["Upcoming rocket launches worldwide"],"logo":"/20-ic-launches.png"},"trivia":{"n":"Trivia quiz","short":"Trivia quiz","d":"Get a few trivia questions","site":"https://opentdb.com","p":"Get a few trivia questions. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Get a few trivia questions","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Trivia quiz to get a few trivia questions","Use Trivia quiz to read-only, no account needed"],"read":["Get a few trivia questions","Read-only, no account needed"],"write":[],"logo":"/20-ic-trivia.png"},"monday":{"n":"Monday","short":"Monday","d":"Read boards and add items","site":"https://monday.com","p":"Read boards and create items in a board you name. No deleting or overwriting.","can":["Read boards and items","Add an item to an exact named board"],"ro":false,"tok":false,"prompts":["Use Monday to read boards and items","Use Monday to add an item to an exact named board"],"read":["Read boards and items"],"write":["Add an item to an exact named board"],"logo":"/20-ic-monday.png"},"miro":{"n":"Miro","short":"Miro","d":"Read boards and create private boards","site":"https://miro.com","p":"Read your Miro boards and create a private board. No deleting or public sharing.","can":["Read your boards","Create a private board"],"ro":false,"tok":false,"prompts":["Use Miro to read your boards","Use Miro to create a private board"],"read":["Read your boards"],"write":["Create a private board"],"logo":"/20-ic-miro.png"},"clickup":{"n":"ClickUp","short":"ClickUp","d":"Read tasks, create tasks in a chosen list","site":"https://clickup.com","p":"Read your ClickUp tasks or create a task in a list you name. DAX does not delete anything.","can":["Read tasks from authorized Workspaces","Create a task in an exact named list"],"ro":false,"tok":false,"prompts":["Use ClickUp to read tasks from authorized Workspaces","Use ClickUp to create a task in an exact named list"],"read":["Read tasks from authorized Workspaces"],"write":["Create a task in an exact named list"],"logo":"/20-ic-clickup.png"},"github":{"n":"GitHub","short":"GitHub","d":"Read and create things in your repos","site":"https://github.com","p":"Bring your GitHub into DAX chat. Ask in plain English about your repositories, issues and pull requests, or tell DAX to create something. Every change is shown to you as a Confirm card first and nothing happens until you tap Confirm. DAX never deletes anything and never pushes straight to your main branch.","can":["Read repos, issues, pull requests and commits","Create a new repo (public or private)","Create a branch, an issue or a comment","Commit a file through a new branch and pull request"],"ro":false,"tok":false,"prompts":["Use GitHub to read repos, issues, pull requests and commits","Use GitHub to create a new repo (public or private)","Use GitHub to create a branch, an issue or a comment"],"read":["Read repos, issues, pull requests and commits"],"write":["Create a new repo (public or private)","Create a branch, an issue or a comment","Commit a file through a new branch and pull request"],"logo":"/20-ic-github.png"},"notion":{"n":"Notion","short":"Notion","d":"Read pages and add new notes","site":"https://www.notion.so","p":"Bring your Notion into DAX chat. DAX can look through the pages you shared with it and add new notes for you from a simple message. It only adds new pages and never edits or deletes your existing ones.","can":["Search and read pages and databases you shared","Create a new page with a title and text","Summarise your recent pages"],"ro":false,"tok":false,"prompts":["Use Notion to search and read pages and databases you shared","Use Notion to create a new page with a title and text","Use Notion to summarise your recent pages"],"read":["Search and read pages and databases you shared","Summarise your recent pages"],"write":["Create a new page with a title and text"],"logo":"/20-ic-notion.png"},"slack":{"n":"Slack","short":"Slack","d":"Read channels, post messages","site":"https://slack.com","p":"Bring your Slack channels into DAX chat. Ask what was said in a channel, or tell DAX to post a message. DAX only reads public channels and posts messages; it never deletes anything.","can":["Read recent messages in public channels","Post a message to a channel","Include Slack in your daily summary"],"ro":false,"tok":false,"prompts":["Use Slack to read recent messages in public channels","Use Slack to post a message to a channel","Use Slack to include Slack in your daily summary"],"read":["Read recent messages in public channels","Include Slack in your daily summary"],"write":["Post a message to a channel"],"logo":"/20-ic-slack.png"},"airtable":{"n":"Airtable","short":"Airtable","d":"Read bases, add records","site":"https://airtable.com","p":"Bring your Airtable bases into DAX chat. Ask what is in them, or tell DAX to add a record. DAX only adds records and never deletes them.","can":["Read your bases and first rows","Add a record to your first base"],"ro":false,"tok":false,"prompts":["Use Airtable to read your bases and first rows","Use Airtable to add a record to your first base"],"read":["Read your bases and first rows"],"write":["Add a record to your first base"],"logo":"/20-ic-airtable.png"},"asana":{"n":"Asana","short":"Asana","d":"Read your tasks, create new ones","site":"https://asana.com","p":"Bring your Asana tasks into DAX chat. Ask what is on your list, or tell DAX to create a task. DAX only creates tasks and never deletes them.","can":["Read your incomplete tasks","Create a task assigned to you","Include Asana in your daily summary"],"ro":false,"tok":false,"prompts":["Use Asana to read your incomplete tasks","Use Asana to create a task assigned to you","Use Asana to include Asana in your daily summary"],"read":["Read your incomplete tasks","Include Asana in your daily summary"],"write":["Create a task assigned to you"],"logo":"/20-ic-asana.png"},"linear":{"n":"Linear","short":"Linear","d":"Read issues, create new ones","site":"https://linear.app","p":"Bring your Linear issues into DAX chat. Ask what is open or in progress, or tell DAX to create an issue. DAX only creates issues and never deletes them.","can":["Read your latest issues and their status","Create an issue in your first team","Include Linear in your daily summary"],"ro":false,"tok":false,"prompts":["Use Linear to read your latest issues and their status","Use Linear to create an issue in your first team","Use Linear to include Linear in your daily summary"],"read":["Read your latest issues and their status","Include Linear in your daily summary"],"write":["Create an issue in your first team"],"logo":"/20-ic-linear.png"},"trello":{"n":"Trello","short":"Trello","d":"Read boards, add and move cards","site":"https://trello.com","p":"Bring your Trello boards into DAX chat. Ask what is pending, or tell DAX to add or move a card. DAX only creates and moves cards, and never deletes them.","can":["Read your boards, lists and cards","Create a card in any list","Move a card to another list","Include Trello in your daily summary"],"ro":false,"tok":false,"prompts":["Use Trello to read your boards, lists and cards","Use Trello to create a card in any list","Use Trello to move a card to another list"],"read":["Read your boards, lists and cards","Include Trello in your daily summary"],"write":["Create a card in any list","Move a card to another list"],"logo":"/20-ic-trello.png"},"dropbox":{"n":"Dropbox","short":"Dropbox","d":"Read and save files in the DAX folder","site":"https://www.dropbox.com","p":"Bring Dropbox into DAX chat. DAX works inside its own DAX folder in your Dropbox, so the rest of your files stay untouched. It saves new files and never deletes or overwrites.","can":["List and read files in the DAX folder","Save a new text file from a message","Confirm the saved file name back in chat"],"ro":false,"tok":false,"prompts":["Use Dropbox to list and read files in the DAX folder","Use Dropbox to save a new text file from a message","Use Dropbox to confirm the saved file name back in chat"],"read":["List and read files in the DAX folder"],"write":["Save a new text file from a message","Confirm the saved file name back in chat"],"logo":"/20-ic-dropbox.png"},"canva":{"n":"Canva","short":"Canva","d":"See your designs and create new ones","site":"https://www.canva.com","p":"Bring your Canva design workflow into DAX chat. Ask DAX to start a new design or to find one you already made, and it gives you the link to open and edit in Canva. DAX creates designs only and never deletes them.","can":["See your recent designs","Create a new doc, whiteboard or presentation","Give you the edit link right in chat"],"ro":false,"tok":false,"prompts":["Use Canva to see your recent designs","Use Canva to create a new doc, whiteboard or presentation","Use Canva to give you the edit link right in chat"],"read":[],"write":["See your recent designs","Create a new doc, whiteboard or presentation","Give you the edit link right in chat"],"logo":"/20-ic-canva.png"},"huggingface":{"n":"Hugging Face","short":"Hugging Face","d":"Read your models, datasets and spaces","site":"https://huggingface.co","p":"Bring your Hugging Face account into DAX chat. DAX can list and look up your models, datasets and spaces. This connection is read-only, so DAX cannot change or delete anything there.","can":["List your models, datasets and spaces","Show details and recent updates","Read-only: no edits, uploads or deletes"],"ro":false,"tok":false,"prompts":["Use Hugging Face to list your models, datasets and spaces","Use Hugging Face to show details and recent updates","Use Hugging Face to read-only: no edits, uploads or deletes"],"read":["List your models, datasets and spaces","Show details and recent updates","Read-only: no edits, uploads or deletes"],"write":[],"logo":"/20-ic-huggingface.png"},"cloudflare":{"n":"Cloudflare","short":"Cloudflare","d":"Read your account, domains and DNS","site":"https://dash.cloudflare.com","p":"Bring your Cloudflare account into DAX chat. Ask about your account, domains and DNS settings and DAX reads the answer live. This connection is read-only, so DAX cannot change any settings.","can":["Read account info","List your domains (zones) and their status","Read DNS settings","Read-only: no changes to your settings"],"ro":false,"tok":false,"prompts":["Use Cloudflare to read account info","Use Cloudflare to list your domains (zones) and their status","Use Cloudflare to read DNS settings"],"read":["Read account info","List your domains (zones) and their status","Read DNS settings","Read-only: no changes to your settings"],"write":[],"logo":"/20-ic-cloudflare.png"},"gitlab":{"n":"GitLab","short":"GitLab","d":"Read projects, create issues","site":"https://gitlab.com","p":"Bring your GitLab projects into DAX chat. Ask what is in your projects, or tell DAX to create an issue. DAX only creates issues and never deletes anything.","can":["Read your projects","Create an issue in your latest project"],"ro":false,"tok":false,"prompts":["Use GitLab to read your projects","Use GitLab to create an issue in your latest project"],"read":["Read your projects"],"write":["Create an issue in your latest project"],"logo":"/20-ic-gitlab.png"},"jira":{"n":"Jira","short":"Jira","d":"Read issues, create new ones","site":"https://www.atlassian.com/software/jira","p":"Bring your Jira issues into DAX chat. Ask what is open, or tell DAX to create an issue. DAX only creates issues and never deletes anything.","can":["Read your recent issues","Create an issue in your first project"],"ro":false,"tok":false,"prompts":["Use Jira to read your recent issues","Use Jira to create an issue in your first project"],"read":["Read your recent issues"],"write":["Create an issue in your first project"],"logo":"/20-ic-jira.png"},"bitbucket":{"n":"Bitbucket","short":"Bitbucket","d":"Read repos, create private repos","site":"https://bitbucket.org","p":"Bring your Bitbucket repositories into DAX chat. Ask what repos you have, or tell DAX to create a new private repository. DAX never deletes anything.","can":["Read your repositories","Create a private repository"],"ro":false,"tok":false,"prompts":["Use Bitbucket to read your repositories","Use Bitbucket to create a private repository"],"read":["Read your repositories"],"write":["Create a private repository"],"logo":"/20-ic-bitbucket.png"},"raindrop":{"n":"Raindrop","short":"Raindrop","d":"Read and save bookmarks","site":"https://raindrop.io","p":"Bring your Raindrop.io bookmarks into DAX chat. Ask what is in your collections, or tell DAX to save a link. DAX only adds new bookmarks and never deletes anything.","can":["Read collections and bookmarks","Save a new bookmark link"],"ro":false,"tok":false,"prompts":["Use Raindrop to read collections and bookmarks","Use Raindrop to save a new bookmark link"],"read":["Read collections and bookmarks"],"write":["Save a new bookmark link"],"logo":"/20-ic-raindrop.png"},"sentry":{"n":"Sentry","short":"Sentry","d":"Read projects and issues, create projects","site":"https://sentry.io","p":"Bring your Sentry error monitoring into DAX chat. Ask about projects and unresolved issues, or tell DAX to create a new project. DAX never deletes anything.","can":["Read projects and unresolved issues","Create a new project"],"ro":false,"tok":false,"prompts":["Use Sentry to read projects and unresolved issues","Use Sentry to create a new project"],"read":["Read projects and unresolved issues"],"write":["Create a new project"],"logo":"/20-ic-sentry.png"},"vercel":{"n":"Vercel","short":"Vercel","d":"Read projects and deployments, create projects","site":"https://vercel.com/account/tokens","p":"See your Vercel projects and latest deployments in chat, and create new projects. Connect with a Vercel access token (Account Settings, Tokens).","can":["Read projects and deployments","Create a new project"],"ro":false,"tok":true,"prompts":["Use Vercel to read projects and deployments","Use Vercel to create a new project"],"read":["Read projects and deployments"],"write":["Create a new project"],"logo":"/20-ic-vercel.png"},"todoist":{"n":"Todoist","short":"Todoist","d":"Read tasks due today, add tasks","site":"https://todoist.com/app/settings/integrations/developer","p":"See your Todoist tasks in chat and add new ones. Connect with your Todoist API token (Settings, Integrations, Developer). DAX never deletes tasks.","can":["Read tasks due today or overdue","Add a new task"],"ro":false,"tok":true,"prompts":["Use Todoist to read tasks due today or overdue","Use Todoist to add a new task"],"read":["Read tasks due today or overdue"],"write":["Add a new task"],"logo":"/20-ic-todoist.png"},"telegram":{"n":"Telegram bot","short":"Telegram bot","d":"Send yourself messages from DAX","site":"https://t.me/BotFather","p":"Let DAX send a message to your own Telegram chat. Create a free bot with @BotFather, send it any message once, then paste the bot token followed by a space and your chat id.","can":["Send a message to your Telegram chat"],"ro":false,"tok":true,"prompts":["Use Telegram bot to send a message to your Telegram chat"],"read":[],"write":["Send a message to your Telegram chat"],"logo":"/20-ic-telegram.png"},"discord":{"n":"Discord webhook","short":"Discord webhook","d":"Post to a Discord channel","site":"https://support.discord.com/hc/en-us/articles/228383668-Intro-to-Webhooks","p":"Let DAX post a message to a Discord channel you choose. Paste the channel's webhook URL (channel settings, Integrations, Webhooks).","can":["Post a message to the channel"],"ro":false,"tok":true,"prompts":["Use Discord webhook to post a message to the channel"],"read":[],"write":["Post a message to the channel"],"logo":"/20-ic-discord.png"},"ics":{"n":"Calendar (private ICS link)","short":"Calendar","d":"Read upcoming events from any calendar app","site":"https://support.google.com/calendar/answer/37648","p":"See upcoming events from Outlook, Apple, Google or Proton Calendar in chat. Paste the calendar's private secret ICS address. Read-only; times are shown in UTC.","can":["Read upcoming events"],"ro":false,"tok":true,"prompts":["Use Calendar to read upcoming events"],"read":["Read upcoming events"],"write":[],"logo":"/20-ic-ics.png"},"render":{"n":"Render","short":"Render","d":"List your Render services","site":"https://dashboard.render.com/account/api-keys","p":"See your Render services in chat. Connect with a Render API key (Account Settings, API Keys). Read-only.","can":["List services and their state"],"ro":false,"tok":true,"prompts":["Use Render to list services and their state"],"read":["List services and their state"],"write":[],"logo":"/20-ic-render.png"},"netlify":{"n":"Netlify","short":"Netlify","d":"List your Netlify sites","site":"https://app.netlify.com/user/applications","p":"See your Netlify sites in chat. Connect with a Netlify personal access token (User settings, Applications). Read-only.","can":["List sites"],"ro":false,"tok":true,"prompts":["Use Netlify to list sites"],"read":["List sites"],"write":[],"logo":"/20-ic-netlify.png"},"figma":{"n":"Figma","short":"Figma","d":"Account info, read files by link","site":"https://www.figma.com/settings","p":"Connect your Figma account with a personal access token (Settings, Security). The free token cannot list all files; reading a file works by its link.","can":["Show account info"],"ro":false,"tok":true,"prompts":["Use Figma to show account info"],"read":["Show account info"],"write":[],"logo":"/20-ic-figma.png"},"stripe":{"n":"Stripe","short":"Stripe","d":"Read balance and recent payments","site":"https://dashboard.stripe.com/apikeys","p":"See your Stripe balance and recent payments in chat. Use a restricted read-only key. Test-mode keys are labelled as test mode. Read-only, DAX can never move money.","can":["Read balance","Read recent charges"],"ro":false,"tok":true,"prompts":["Use Stripe to read balance","Use Stripe to read recent charges"],"read":["Read balance","Read recent charges"],"write":[],"logo":"/20-ic-stripe.png"},"weather":{"n":"Weather","short":"Weather","d":"Live weather for any city, always on","site":"https://open-meteo.com","p":"Live weather inside DAX chat. Ask about any city in your own words and DAX fetches the current conditions and forecast. No login is needed, it is always on.","can":["Current weather for any city","Short forecast for the coming days","No account, always on"],"ro":false,"tok":false,"prompts":["Use Weather to current weather for any city","Use Weather to short forecast for the coming days","Use Weather to no account, always on"],"read":[],"write":["Current weather for any city","Short forecast for the coming days","No account, always on"],"logo":"/20-ic-weather.png"},"stackexchange":{"n":"Stack Overflow","short":"Stack Overflow","d":"Search programming answers","site":"https://stackoverflow.com","p":"Search programming questions and answers on Stack Overflow. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Search programming questions and answers","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Stack Overflow to search programming questions and answers","Use Stack Overflow to read-only, no account needed"],"read":["Search programming questions and answers","Read-only, no account needed"],"write":[],"logo":"/20-ic-stackexchange.png"},"npm":{"n":"npm","short":"npm","d":"Find Node.js packages","site":"https://www.npmjs.com","p":"Find Node.js packages on the npm registry. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Find Node.js packages","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use npm to find Node.js packages","Use npm to read-only, no account needed"],"read":["Read-only, no account needed"],"write":["Find Node.js packages"],"logo":"/20-ic-npm.png"},"pypi":{"n":"PyPI","short":"PyPI","d":"Look up Python packages","site":"https://pypi.org","p":"Look up Python packages on PyPI by name. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Look up Python packages by name","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use PyPI to look up Python packages by name","Use PyPI to read-only, no account needed"],"read":["Read-only, no account needed"],"write":["Look up Python packages by name"],"logo":"/20-ic-pypi.png"},"itunes":{"n":"Apple Podcasts","short":"Apple Podcasts","d":"Find podcasts","site":"https://podcasts.apple.com","p":"Find podcasts in the Apple Podcasts catalogue. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Find podcasts","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Apple Podcasts to find podcasts","Use Apple Podcasts to read-only, no account needed"],"read":["Read-only, no account needed"],"write":["Find podcasts"],"logo":"/20-ic-itunes.png"},"wikidata":{"n":"Wikidata","short":"Wikidata","d":"Look up structured facts","site":"https://www.wikidata.org","p":"Look up structured facts and entities in Wikidata. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Look up structured facts and entities","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Wikidata to look up structured facts and entities","Use Wikidata to read-only, no account needed"],"read":["Read-only, no account needed"],"write":["Look up structured facts and entities"],"logo":"/20-ic-wikidata.png"},"osm":{"n":"OpenStreetMap","short":"OpenStreetMap","d":"Find places and coordinates","site":"https://www.openstreetmap.org","p":"Find places and their coordinates with OpenStreetMap. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Find places and coordinates","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use OpenStreetMap to find places and coordinates","Use OpenStreetMap to read-only, no account needed"],"read":["Read-only, no account needed"],"write":["Find places and coordinates"],"logo":"/20-ic-osm.png"},"archive":{"n":"Internet Archive","short":"Internet Archive","d":"Search public-domain books and media","site":"https://archive.org","p":"Search public-domain books, audio and media in the Internet Archive. Read-only public data. No account or sign-in needed. DAX cannot post, change or delete anything here.","can":["Search public-domain books and media","Read-only, no account needed"],"ro":true,"tok":false,"prompts":["Use Internet Archive to search public-domain books and media","Use Internet Archive to read-only, no account needed"],"read":["Search public-domain books and media","Read-only, no account needed"],"write":[],"logo":"/20-ic-archive.png"},"brevo":{"n":"Brevo","short":"Brevo","d":"Read your contacts, add a contact","site":"https://app.brevo.com/settings/keys/api","p":"Connect Brevo (free plan) with an API key from SMTP & API settings. DAX reads your account and latest contacts, and can add a contact after you confirm it on a card. It never sends emails.","can":["Read account and contact count","Read latest contacts","Add a contact (with confirmation)"],"ro":false,"tok":true,"prompts":["Use Brevo to read account and contact count","Use Brevo to read latest contacts"],"read":["Read account and contact count","Read latest contacts"],"write":["Add a contact (with confirmation)"]},"toggl":{"n":"Toggl Track","short":"Toggl Track","d":"Read time entries, start a timer","site":"https://track.toggl.com/profile","p":"Connect Toggl Track (free plan) with the API token at the bottom of your profile page. DAX reads your current timer and recent entries, and can start a timer after you confirm.","can":["Read the running timer","Read recent time entries","Start a timer (with confirmation)"],"ro":false,"tok":true,"prompts":["Use Toggl Track to read the running timer","Use Toggl Track to read recent time entries"],"read":["Read the running timer","Read recent time entries"],"write":["Start a timer (with confirmation)"]},"bitly":{"n":"Bitly","short":"Bitly","d":"Read your links, shorten a link","site":"https://bitly.com","p":"Connect Bitly with one tap. DAX lists your latest short links and can shorten a link after you confirm.","can":["Read recent short links","Shorten a link (with confirmation)"],"ro":false,"tok":false,"prompts":["Use Bitly to read recent short links","Use Bitly to shorten a link"],"read":["Read recent short links"],"write":["Shorten a link (with confirmation)"]},"devtoaccount":{"n":"Dev.to account","short":"Dev.to account","d":"Read your posts, save a draft","site":"https://dev.to/settings/extensions","p":"Connect your own Dev.to account with an API key. DAX reads your posts and drafts, and can save a DRAFT after you confirm. It never publishes.","can":["Read your posts and drafts","Create a draft (never published)"],"ro":false,"tok":true,"prompts":["Use Dev.to account to read your posts and drafts","Use Dev.to account to create a draft"],"read":["Read your posts and drafts"],"write":["Create a draft (never published)"]},"supabase":{"n":"Supabase","short":"Supabase","d":"Read your projects","site":"https://supabase.com/dashboard/account/tokens","p":"Connect Supabase (free plan) with a personal access token. Read-only: DAX lists your projects and their status. It cannot change or delete anything.","can":["Read project list and status"],"ro":false,"tok":true,"prompts":["Use Supabase to read project list and status"],"read":["Read project list and status"],"write":[]},"neon":{"n":"Neon","short":"Neon","d":"Read your Postgres projects","site":"https://console.neon.tech/app/settings/api-keys","p":"Connect Neon (free plan) with an API key. Read-only: DAX lists your projects. It cannot change or delete anything.","can":["Read project list"],"ro":false,"tok":true,"prompts":["Use Neon to read project list"],"read":["Read project list"],"write":[]},"cfapi":{"n":"Cloudflare (API token)","short":"Cloudflare (API token)","d":"Read zones and DNS records","site":"https://dash.cloudflare.com/profile/api-tokens","p":"Connect Cloudflare with a read-only API token (Zone Read and DNS Read). DAX lists your domains and DNS records. Read-only, it cannot change DNS.","can":["Read zones (domains)","Read DNS records"],"ro":false,"tok":true,"prompts":["Use Cloudflare (API token) to read zones","Use Cloudflare (API token) to read DNS records"],"read":["Read zones (domains)","Read DNS records"],"write":[]},"gtasks":{"n":"Google Tasks","short":"Google Tasks","d":"Read your tasks, add a task","site":"https://tasks.google.com","p":"Connect Google Tasks with one tap. DAX reads your task lists and can add a task after you confirm it on a card. It never deletes or completes tasks.","can":["Read task lists and open tasks","Add a task (with confirmation)"],"ro":false,"tok":false,"prompts":["Use Google Tasks to read task lists and open tasks","Use Google Tasks to add a task"],"read":["Read task lists and open tasks"],"write":["Add a task (with confirmation)"]},"gcontacts":{"n":"Google Contacts","short":"Google Contacts","d":"Read your contacts","site":"https://contacts.google.com","p":"Connect Google Contacts with one tap. Read-only: DAX looks up names and emails. It cannot change or delete contacts.","can":["Read contacts (names and emails)"],"ro":false,"tok":false,"prompts":["Use Google Contacts to read contacts"],"read":["Read contacts (names and emails)"],"write":[]},"youtube":{"n":"YouTube","short":"YouTube","d":"Read your channel and subscriptions","site":"https://www.youtube.com","p":"Connect YouTube with one tap. Read-only: DAX reads your channel stats and subscriptions. It cannot upload, comment or delete.","can":["Read channel and subscriber stats","Read subscriptions"],"ro":false,"tok":false,"prompts":["Use YouTube to read channel and subscriber stats","Use YouTube to read subscriptions"],"read":["Read channel and subscriber stats","Read subscriptions"],"write":[]},"spotify":{"n":"Spotify","short":"Spotify","d":"Read playlists, create a private playlist","site":"https://open.spotify.com","p":"Connect Spotify with one tap. DAX reads your playlists and top tracks, and can create a PRIVATE playlist after you confirm. It cannot play, delete or change existing playlists.","can":["Read profile, playlists and top tracks","Create a private playlist (with confirmation)"],"ro":false,"tok":false,"prompts":["Use Spotify to read profile, playlists and top tracks","Use Spotify to create a private playlist"],"read":["Read profile, playlists and top tracks"],"write":["Create a private playlist (with confirmation)"]},"zoom":{"n":"Zoom","short":"Zoom","d":"Read upcoming meetings","site":"https://zoom.us","p":"Connect Zoom with one tap. Read-only: DAX lists your upcoming meetings and join links.","can":["Read account","Read upcoming meetings"],"ro":false,"tok":false,"prompts":["Use Zoom to read account","Use Zoom to read upcoming meetings"],"read":["Read account","Read upcoming meetings"],"write":[]},"box":{"n":"Box","short":"Box","d":"Read your files","site":"https://app.box.com","p":"Connect Box with one tap. Read-only: DAX lists files and folders in your root folder.","can":["Read account","Read root folder items"],"ro":false,"tok":false,"prompts":["Use Box to read account","Use Box to read root folder items"],"read":["Read account","Read root folder items"],"write":[]},"calendly":{"n":"Calendly","short":"Calendly","d":"Read bookings and event types","site":"https://calendly.com","p":"Connect Calendly with one tap. Read-only: DAX reads booked events and your event types.","can":["Read booked events","Read event types"],"ro":false,"tok":false,"prompts":["Use Calendly to read booked events","Use Calendly to read event types"],"read":["Read booked events","Read event types"],"write":[]},"typeform":{"n":"Typeform","short":"Typeform","d":"Read your forms","site":"https://admin.typeform.com","p":"Connect Typeform with one tap. Read-only: DAX lists your forms.","can":["Read forms"],"ro":false,"tok":false,"prompts":["Use Typeform to read forms"],"read":["Read forms"],"write":[]},"webflow":{"n":"Webflow","short":"Webflow","d":"Read your sites","site":"https://webflow.com","p":"Connect Webflow with one tap. Read-only: DAX lists your sites.","can":["Read sites"],"ro":false,"tok":false,"prompts":["Use Webflow to read sites"],"read":["Read sites"],"write":[]},"mailchimp":{"n":"Mailchimp","short":"Mailchimp","d":"Read your audiences","site":"https://mailchimp.com","p":"Connect Mailchimp with one tap. Read-only: DAX lists your audiences and contact counts. It never sends campaigns.","can":["Read audiences and contact counts"],"ro":false,"tok":false,"prompts":["Use Mailchimp to read audiences and contact counts"],"read":["Read audiences and contact counts"],"write":[]},"hubspot":{"n":"HubSpot","short":"HubSpot","d":"Read contacts, add a contact","site":"https://app.hubspot.com","p":"Connect HubSpot with one tap. DAX reads recent CRM contacts and can add a contact after you confirm. It never deletes or emails anyone.","can":["Read recent contacts","Add a contact (with confirmation)"],"ro":false,"tok":false,"prompts":["Use HubSpot to read recent contacts","Use HubSpot to add a contact"],"read":["Read recent contacts"],"write":["Add a contact (with confirmation)"]},"strava":{"n":"Strava","short":"Strava","d":"Read your activities","site":"https://www.strava.com","p":"Connect Strava with one tap. Read-only: DAX reads your profile and latest activities.","can":["Read athlete profile","Read recent activities"],"ro":false,"tok":false,"prompts":["Use Strava to read athlete profile","Use Strava to read recent activities"],"read":["Read athlete profile","Read recent activities"],"write":[]},"twitch":{"n":"Twitch","short":"Twitch","d":"Read followed channels","site":"https://www.twitch.tv","p":"Connect Twitch with one tap. Read-only: DAX reads your profile and the channels you follow.","can":["Read profile","Read followed channels"],"ro":false,"tok":false,"prompts":["Use Twitch to read profile","Use Twitch to read followed channels"],"read":["Read profile","Read followed channels"],"write":[]},"ticktick":{"n":"TickTick","short":"TickTick","d":"Read tasks, add a task","site":"https://ticktick.com","p":"Connect TickTick with one tap. DAX reads your projects and open tasks, and can add a task after you confirm.","can":["Read projects and open tasks","Add a task (with confirmation)"],"ro":false,"tok":false,"prompts":["Use TickTick to read projects and open tasks","Use TickTick to add a task"],"read":["Read projects and open tasks"],"write":["Add a task (with confirmation)"]},"fitbit":{"n":"Fitbit","short":"Fitbit","d":"Read profile and today activity","site":"https://www.fitbit.com","p":"Connect Fitbit with one tap. Read-only: DAX reads your profile and today's activity summary.","can":["Read profile","Read today's activity"],"ro":false,"tok":false,"prompts":["Use Fitbit to read profile","Use Fitbit to read today's activity"],"read":["Read profile","Read today's activity"],"write":[]}}});

let rc = null;
function init(r) { rc = r; }
function J(res, code, o) { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); }
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);
// --- image generation: Cloudflare Workers AI (klein-9b, klein-4b, schnell), Pollinations as last fallback; results cached in Redis 7 days
const CF_ACC = process.env.CF_ACCOUNT_ID || '', CF_TOK = process.env.CF_API_TOKEN || '';
const IMGSIZES = { '1024x1024': [1024, 1024], '768x768': [768, 768], '512x512': [512, 512], '1024x576': [1024, 576], '576x1024': [576, 1024] };
const imgId = (p, s) => require('crypto').createHash('sha1').update(p + '|' + s).digest('hex').slice(0, 16);
async function cfRun(model, prompt, w, h, multipart) {
  const url = 'https://api.cloudflare.com/client/v4/accounts/' + CF_ACC + '/ai/run/' + model;
  const opt = { method: 'POST', headers: { authorization: 'Bearer ' + CF_TOK }, signal: AbortSignal.timeout(60000) };
  if (multipart) { const f = new FormData(); f.append('prompt', prompt); f.append('width', String(w)); f.append('height', String(h)); opt.body = f; }
  else { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify({ prompt, width: w, height: h }); }
  const r = await fetch(url, opt);
  if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error(model.split('/').pop() + ' ' + r.status + ' ' + t.slice(0, 100)); }
  const j = await r.json();
  if (!j.result || !j.result.image) throw new Error(model.split('/').pop() + ' no image');
  return j.result.image;
}
async function pollinations(prompt, w, h) {
  const u = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt.slice(0, 300)) + '?width=' + w + '&height=' + h + '&nologo=true';
  const r = await fetch(u, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('pollinations ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 2000) throw new Error('pollinations tiny response');
  return buf.toString('base64');
}
async function imageGen(promptRaw, sizeRaw, uid) {
  const prompt = String(promptRaw || '').replace(/[<>"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400);
  if (prompt.length < 3) return { error: 'Describe the image you want in a few words.' };
  if (!uid) return { error: 'Please sign in to create images.', auth: true };
  const size = IMGSIZES[sizeRaw] ? sizeRaw : '1024x1024'; const wh = IMGSIZES[size];
  const id = imgId(prompt, size);
  const own = async () => { try { if (rc && uid) { await rc(['SADD', 'imgown:' + id, uid]); await rc(['EXPIRE', 'imgown:' + id, 7 * 86400]); } } catch { } };
  try { if (rc) { const hit = await rc(['GET', 'img:' + id]); if (hit) { await own(); return { ok: true, id, url: '/api/image/get?id=' + id, model: 'cache', cached: true, size }; } } } catch { }
  if (LIM.hit('img-u:' + uid, 10, 86400e3)) return { error: 'You have reached your daily image limit (10 per account). Please try again tomorrow.' };
  if (LIM.day('img', 150)) return { error: 'Daily free image limit reached. Please try again tomorrow.' };
  let b64 = '', model = '';
  if (CF_ACC && CF_TOK) {
    for (const [m, mp] of [['@cf/black-forest-labs/flux-2-klein-9b', true], ['@cf/black-forest-labs/flux-2-klein-4b', true], ['@cf/black-forest-labs/flux-1-schnell', false]]) {
      try { b64 = await cfRun(m, prompt, wh[0], wh[1], mp); model = m.split('/').pop(); break; } catch (e) { console.log('imagegen', e.message); }
    }
  }
  if (!b64) { try { b64 = await pollinations(prompt, wh[0], wh[1]); model = 'pollinations'; } catch (e) { console.log('imagegen', e.message); } }
  if (!b64) return { error: 'Image generation is unavailable right now. Please try again in a minute.' };
  try { if (rc) { await rc(['SET', 'img:' + id, 'data:image/jpeg;base64,' + b64]); await rc(['EXPIRE', 'img:' + id, 7 * 86400]); } } catch { }
  await own();
  return { ok: true, id, url: '/api/image/get?id=' + id, model, cached: false, size };
}
async function handle(req, res, ip, uid) {
  const u = req.url.split('?')[0];
  if (req.method === 'GET' && u === '/api/app/version') { J(res, 200, VERSION); return true; }
  if (req.method === 'GET' && u === '/api/app/conn-meta') { res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' }); res.end(CONN_META); return true; }
  if (req.method === 'POST' && u === '/api/tts') {
    if (LIM.hit('tts-ip:' + ip, 20, 3600e3)) { J(res, 429, { error: 'Too many requests. Please try again shortly.' }); return true; }
    let b = '', big = false;
    req.on('data', c => { b += c; if (b.length > 12000) { big = true; req.destroy(); } });
    req.on('end', async () => {
      if (big) return;
      let j = {};
      try { j = JSON.parse(b || '{}'); } catch { J(res, 400, { error: 'Bad request.' }); return; }
      if (!uid) { J(res, 401, { error: 'Please sign in to use read aloud.' }); return; }
      const text = String(j.text == null ? '' : j.text).replace(/\s+/g, ' ').trim();
      if (text.length < 1 || text.length > 1500) { J(res, 400, { error: 'Text must be 1-1500 characters.' }); return; }
      const voice = String(j.voice || 'en-US-EmmaMultilingualNeural');
      if (TTS_VOICES.indexOf(voice) < 0) { J(res, 400, { error: 'Unknown voice.' }); return; }
      let rate = String(j.rate || '+0%');
      if (!/^[+-]([0-9]|[1-4][0-9]|50)%$/.test(rate)) rate = '+0%';
      if (LIM.hit('tts-u:' + uid, 30, 86400e3)) { J(res, 429, { error: 'You have reached your daily read-aloud limit (30 per account). Please try again tomorrow.' }); return; }
      if (LIM.day('tts', 400)) { J(res, 429, { error: 'Daily free read-aloud limit reached. Please try again tomorrow.' }); return; }
      try {
        const r = await synthTts(text, voice, rate, 25000);
        res.writeHead(200, { 'content-type': 'audio/mpeg', 'cache-control': 'no-store', 'content-length': r.buf.length });
        res.end(r.buf);
      } catch (e) {
        J(res, 502, { error: 'Read aloud is unavailable right now. Please try again.' });
      }
    });
    return true;
  }
  if (req.method === 'GET' && u === '/api/image/get') {
    const id = (String(req.url).match(/[?&]id=([a-f0-9]{16})/) || [])[1];
    if (!id) { J(res, 400, { error: 'bad id' }); return true; }
    let d = null, owners = null; try { if (rc) { d = await rc(['GET', 'img:' + id]); owners = await rc(['SMEMBERS', 'imgown:' + id]); } } catch { }
    if (!d) { J(res, 404, { error: 'Image not found or expired' }); return true; }
    if (owners && owners.length && (!uid || owners.indexOf(uid) < 0)) { J(res, uid ? 404 : 401, { error: uid ? 'Image not found or expired' : 'Sign in to view this image.' }); return true; }
    if (!owners || !owners.length) { J(res, 404, { error: 'Image not found or expired' }); return true; }
    const b64 = String(d).replace(/^data:image\/[a-z]+;base64,/, '');
    const buf = Buffer.from(b64, 'base64');
    res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=604800', 'content-length': buf.length });
    res.end(buf); return true;
  }
  if (req.method === 'POST' && u === '/api/image') {
    if (LIM.hit('img-ip:' + ip, 20, 3600e3)) { J(res, 429, { error: 'Too many images. Please try again shortly.' }); return true; }
    let b = '', big = false;
    req.on('data', c => { b += c; if (b.length > 4000) { big = true; req.destroy(); } });
    req.on('end', async () => {
      if (big) return;
      try { const j = JSON.parse(b || '{}'); const r = await imageGen(j.prompt, j.size, uid); J(res, r.ok ? 200 : (r.auth ? 401 : 502), r); }
      catch (e) { J(res, 400, { error: 'Bad request.' }); }
    });
    return true;
  }
  if (req.method === 'POST' && u === '/api/crash') {
    if (LIM.hit('crash-ip:' + ip, 20, 3600e3)) { J(res, 429, { error: 'Too many reports.' }); return true; }
    let b = '', big = false;
    req.on('data', c => { b += c; if (b.length > 14000) { big = true; req.destroy(); } });
    req.on('end', async () => {
      if (big) return;
      try {
        const j = JSON.parse(b || '{}');
        const rec = { at: Date.now(), stack: clip(j.stack || j.stacktrace, 8000), appVersion: clip(j.appVersion || j.version, 40), device: clip(j.device, 120), os: clip(j.os, 40), thread: clip(j.thread, 60) };
        if (!rec.stack) return J(res, 400, { error: 'stack is required' });
        console.log('CRASH', JSON.stringify(rec).slice(0, 3000));
        try { if (rc) { await rc(['LPUSH', 'crash:log', JSON.stringify(rec)]); await rc(['LTRIM', 'crash:log', 0, 199]); await rc(['EXPIRE', 'crash:log', 30 * 86400]); } } catch {}
        J(res, 200, { ok: true });
      } catch { J(res, 400, { error: 'Bad request.' }); }
    });
    return true;
  }
  return false;
}

const TTS_VOICES = [
  'hi-IN-SwaraNeural', 'hi-IN-MadhurNeural',
  'ur-PK-UzmaNeural', 'ur-PK-AsadNeural', 'ur-IN-GulNeural', 'ur-IN-SalmanNeural',
  'en-US-EmmaMultilingualNeural', 'en-US-AndrewMultilingualNeural', 'en-US-AvaMultilingualNeural', 'en-US-BrianMultilingualNeural',
  'en-IN-NeerjaNeural', 'en-IN-PrabhatNeural', 'en-GB-SoniaNeural',
];
// --- read-aloud TTS: free Edge neural voices endpoint (unofficial, may break; client falls back to on-device TTS)
const TTS_TLS = require('tls'), TTS_CRYPTO = require('crypto');
// Node port of edge_tts drm.py v2 Sec-MS-GEC token (BigInt transliteration).
const TTS_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const MASK = 0xFFFFFFFFn;
const U32 = (x) => x & MASK;

const SHA256_INITIAL = [0x6A09E667n,0xBB67AE85n,0x3C6EF372n,0xA54FF53An,0x510E527Fn,0x9B05688Cn,0x1F83D9ABn,0x5BE0CD19n];
const SHA256_STATE = [0xFD9FBEA2n,0x91243CE7n,0xBE499094n,0xCD2E1E0An,0x6C006F49n,0x04BD35ABn,0xFEB0A7E4n,0x03EFFBD2n];
const SHA256_SCHEDULE = [0xEB24BF9En,0x1558691Fn,0xA0C09EE2n,0x0CFA32BAn,0xA622EE8Cn,0xD1DD9491n,0xC0DD25A0n,0xF9E70AB6n,0xF0C31573n,0x7058CE4En,0x7188E606n,0x00E5AB33n,0xD258B060n,0x72766564n];
const SHA256_ROUND_CONSTANTS = [0x428A2F98n,0x71374491n,0xB5C0FBCFn,0xE9B5DBA5n,0x3956C25Bn,0x59F111F1n,0x923F82A4n,0xAB1C5ED5n,0xD807AA98n,0x12835B01n,0x243185BEn,0x550C7DC3n,0x72BE5D74n,0x80DEB1FEn,0x9BDC06A7n,0xC19BF174n,0xE49B69C1n,0xEFBE4786n,0x0FC19DC6n,0x240CA1CCn,0x2DE92C6Fn,0x4A7484AAn,0x5CB0A9DCn,0x76F988DAn,0x983E5152n,0xA831C66Dn,0xB00327C8n,0xBF597FC7n,0xC6E00BF3n,0xD5A79147n,0x06CA6351n,0x14292967n,0x27B70A85n,0x2E1B2138n,0x4D2C6DFCn,0x53380D13n,0x650A7354n,0x766A0ABBn,0x81C2C92En,0xA92722C5n];
// NOTE: corrected below from source list (index 47 onward)
const RC = [0x428A2F98n,0x71374491n,0xB5C0FBCFn,0xE9B5DBA5n,0x3956C25Bn,0x59F111F1n,0x923F82A4n,0xAB1C5ED5n,0xD807AA98n,0x12835B01n,0x243185BEn,0x550C7DC3n,0x72BE5D74n,0x80DEB1FEn,0x9BDC06A7n,0xC19BF174n,0xE49B69C1n,0xEFBE4786n,0x0FC19DC6n,0x240CA1CCn,0x2DE92C6Fn,0x4A7484AAn,0x5CB0A9DCn,0x76F988DAn,0x983E5152n,0xA831C66Dn,0xB00327C8n,0xBF597FC7n,0xC6E00BF3n,0xD5A79147n,0x06CA6351n,0x14292967n,0x27B70A85n,0x2E1B2138n,0x4D2C6DFCn,0x53380D13n,0x650A7354n,0x766A0ABBn,0x81C2C92En,0x92722C85n,0xA2BFE8A1n,0xA81A664Bn,0xC24B8B70n,0xC76C51A3n,0xD192E819n,0xD6990624n,0xF40E3585n,0x106AA070n,0x19A4C116n,0x1E376C08n,0x2748774Cn,0x34B0BCB5n,0x391C0CB3n,0x4ED8AA4An,0x5B9CCA4Fn,0x682E6FF3n,0x748F82EEn,0x78A5636Fn,0x84C87814n,0x8CC70208n,0x90BEFFFAn,0xA4506CEBn,0xBEF9A3F7n,0xC67178F2n];
const SHA256_ADJUSTMENT = 0xC9DC06A7n;
const SHA256_BLOCK_CONSTANTS = RC.slice(0, 14).concat([SHA256_ADJUSTMENT], RC.slice(15));
const SHA256_SIGMA0_ADJUSTMENT = 0x059C0B80n;
const SHA256_SIGMA1_ADJUSTMENT = 0x000B92C0n;

const CS64_COEFFICIENTS = [
  [0xE82E91B1n,0xB32700D0n],[0x44DE24C6n,0x88DFF51Dn],[0x3BEB65BCn,0x29514038n],[0xC89C5933n,0xB328CBDFn],
  [0x8D1EC211n,0xD405B4D5n],[0x314EF5D5n,0x26E55F3Cn],[0xE92491B1n,0x607801C6n],[0xF0A5B9D5n,0x82B2C1FBn],
  [0x06064CF3n,0xFA51A3DAn],[0xDA79FA60n,0x207CC464n],[0xBED20560n,0x3C3C74F3n],[0x89F9C9F8n,0xD2D14B61n],
  [0x35FA38C6n,0xBB04A2C1n],[0xCB49E3C6n,0xC5626167n]];
const CS64_FACTOR = 0x82893933n;
const CS64_ADJUSTMENT0 = 0xF2F90B1An;
const CS64_ADJUSTMENT1 = 0x0B1A0000n;

function rol16(v) { v &= MASK; return ((v << 16n) | (v >> 16n)) & MASK; }

function wordsLe4Even(buf) {
  const pad = (4 - (buf.length % 4)) % 4;
  const b = pad ? Buffer.concat([buf, Buffer.alloc(pad)]) : buf;
  if (!b.length) return [];
  const w = [];
  for (let i = 0; i < b.length; i += 4) w.push(BigInt(b.readUInt32LE(i)));
  if (w.length % 2) w.push(0n);
  return w;
}

function sigma0(v) { return U32((v >> 7n) ^ (v << 25n) ^ (v >> 18n) ^ (v << 14n) ^ (v >> 3n)); }
function sigma1(v) { return U32((v >> 17n) ^ (v << 15n) ^ (v >> 19n) ^ (v << 13n) ^ (v >> 10n)); }

function sha256Rounds(state, words, firstRound) {
  firstRound = firstRound || 0;
  let [a,b,c,d,e,f,g,h] = state;
  const constants = firstRound === 14 ? SHA256_BLOCK_CONSTANTS : RC;
  const aligned = Math.min(64, Math.floor((firstRound + 7) / 8) * 8);
  for (let i = firstRound; i < aligned; i++) {
    const rotE = e * 0x100000001n, rotA = a * 0x100000001n;
    const t1 = h + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (g ^ (e & (f ^ g))) + constants[i] + words[i];
    const t2 = ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((a & b) | (c & (a | b)));
    [a,b,c,d,e,f,g,h] = [U32(t1+t2), a, b, c, U32(d+t1), e, f, g];
  }
  for (let i = aligned; i < 64; i += 8) {
    let rotE = e * 0x100000001n, rotA = a * 0x100000001n;
    let t1 = h + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (g ^ (e & (f ^ g))) + constants[i] + words[i];
    d = U32(d + t1);
    h = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((a & b) | (c & (a | b))));
    rotE = d * 0x100000001n; rotA = h * 0x100000001n;
    t1 = g + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (f ^ (d & (e ^ f))) + constants[i+1] + words[i+1];
    c = U32(c + t1);
    g = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((h & a) | (b & (h | a))));
    rotE = c * 0x100000001n; rotA = g * 0x100000001n;
    t1 = f + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (e ^ (c & (d ^ e))) + constants[i+2] + words[i+2];
    b = U32(b + t1);
    f = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((g & h) | (a & (g | h))));
    rotE = b * 0x100000001n; rotA = f * 0x100000001n;
    t1 = e + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (d ^ (b & (c ^ d))) + constants[i+3] + words[i+3];
    a = U32(a + t1);
    e = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((f & g) | (h & (f | g))));
    rotE = a * 0x100000001n; rotA = e * 0x100000001n;
    t1 = d + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (c ^ (a & (b ^ c))) + constants[i+4] + words[i+4];
    h = U32(h + t1);
    d = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((e & f) | (g & (e | f))));
    rotE = h * 0x100000001n; rotA = d * 0x100000001n;
    t1 = c + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (b ^ (h & (a ^ b))) + constants[i+5] + words[i+5];
    g = U32(g + t1);
    c = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((d & e) | (f & (d | e))));
    rotE = g * 0x100000001n; rotA = c * 0x100000001n;
    t1 = b + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (a ^ (g & (h ^ a))) + constants[i+6] + words[i+6];
    f = U32(f + t1);
    b = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((c & d) | (e & (c | d))));
    rotE = f * 0x100000001n; rotA = b * 0x100000001n;
    t1 = a + ((rotE >> 6n) ^ (rotE >> 11n) ^ (rotE >> 25n)) + (h ^ (f & (g ^ h))) + constants[i+7] + words[i+7];
    e = U32(e + t1);
    a = U32(t1 + ((rotA >> 2n) ^ (rotA >> 13n) ^ (rotA >> 22n)) + ((b & c) | (d & (b | c))));
  }
  return [a,b,c,d,e,f,g,h];
}

function expandSchedule(words, firstWord) {
  firstWord = firstWord || 16;
  for (let i = firstWord; i < 64; i++) {
    const x = words[i-2], y = words[i-15];
    const s1 = (x >> 17n) ^ (x << 15n) ^ (x >> 19n) ^ (x << 13n) ^ (x >> 10n);
    const s0 = (y >> 7n) ^ (y << 25n) ^ (y >> 18n) ^ (y << 14n) ^ (y >> 3n);
    words.push(U32(s1 + words[i-7] + s0 + words[i-16]));
  }
}

function sha256Init(data) {
  // data: Buffer of first 7 bytes
  const words = new Array(14).fill(0n);
  words.push(BigInt(parseInt(data.slice(0,3).toString('hex'), 16)));
  words.push(BigInt(data.readUInt32BE(3)));
  for (let i = 16; i < 30; i++) {
    let value = SHA256_SCHEDULE[i - 16];
    if (i - 2 >= 14) value += (i === 16) ? (sigma1(words[i-2]) ^ SHA256_SIGMA1_ADJUSTMENT) : sigma1(words[i-2]);
    if (i - 7 >= 14) value += words[i-7];
    if (i - 15 >= 14) value += (i === 29) ? (sigma0(words[i-15]) ^ SHA256_SIGMA0_ADJUSTMENT) : sigma0(words[i-15]);
    words.push(U32(value));
  }
  words.push(U32(sigma1(words[28]) + words[23] + sigma0(words[15]) + words[14] + SHA256_ADJUSTMENT - RC[14]));
  expandSchedule(words, 31);
  const working = sha256Rounds(SHA256_STATE, words, 14);
  return SHA256_INITIAL.map((x, i) => U32(x + working[i]));
}

function sha256Digest(data) {
  // data: full token buffer (>= 7 bytes)
  const length = 57 + data.length;
  const zeroPad = ((55 - length) % 64 + 64) % 64;
  const lenBuf = Buffer.alloc(8); lenBuf.writeBigUInt64BE(BigInt(length * 8));
  const padded = Buffer.concat([data.slice(7), Buffer.from([0x80]), Buffer.alloc(zeroPad), lenBuf]);
  let state = sha256Init(data.slice(0, 7));
  for (let off = 0; off < padded.length; off += 64) {
    const words = [];
    for (let i = 0; i < 16; i++) words.push(BigInt(padded.readUInt32BE(off + i * 4)));
    expandSchedule(words);
    const working = sha256Rounds(state, words);
    state = state.map((x, i) => U32(x + working[i]));
  }
  const out = Buffer.alloc(32);
  state.forEach((x, i) => out.writeUInt32BE(Number(x), i * 4));
  return out;
}

function cs64Digest(data, digest) {
  let keyA = BigInt(digest.readUInt32LE(0)) | 1n;
  let keyB = BigInt(digest.readUInt32LE(4)) | 1n;
  const factors = [U32(keyA * CS64_FACTOR), U32(keyB * CS64_FACTOR)];
  const terms = CS64_COEFFICIENTS.map((c, i) => U32(c[0] * factors[i % 2]));
  const offsets = CS64_COEFFICIENTS.map(c => c[1]);
  const dataWords = wordsLe4Even(Buffer.concat([Buffer.from([0]), data]));
  dataWords.forEach((word, index) => {
    let term = word * (index % 2 === 0 ? keyA : keyB);
    let offset = rol16(word) * (index % 2 === 0 ? 0xEF0569FBn : 0xC31713DBn);
    if (index === 0) { term += CS64_ADJUSTMENT0 * factors[0]; offset += CS64_ADJUSTMENT1; }
    terms.push(U32(term));
    offsets.push(U32(offset));
  });
  let swapAcc = 0n, swapLast = 0n, state = 0n, acc = 0n;
  for (let i = 0; i < terms.length; i += 2) {
    const x = terms[i], y = terms[i+1];
    let t = rol16(U32(offsets[i] + x));
    let q = U32(t * 0x76F50F34n);
    swapAcc += U32(rol16(q) * 0xC3EFEA97n + q);
    t = rol16(U32(offsets[i+1] + y));
    q = U32(t * 0x1881CE3Cn);
    swapLast = U32(rol16(q) * 0x35BD1EC9n + q);
    swapAcc = U32(swapAcc + swapLast);

    state = U32(state * keyA + x);
    state = U32(rol16(state) * 0xCF98B111n);
    state = U32(rol16(state) * 0x87085B9Fn);
    state = U32(rol16(state) * 0x12CEB96Dn);
    state = U32(rol16(state) * 0x257E1D83n);
    acc += state;
    t = U32(state * keyB + y);
    t = U32(rol16(t) * 0xA27416F5n);
    t = U32(rol16(t) * 0xD38396FFn);
    state = U32(rol16(U32(rol16(t) * 0x7C932B89n)) * 0xBFA49F69n);
    acc = U32(acc + state);
  }
  return [swapLast ^ state, swapAcc ^ acc];
}

function tokenHash(data) {
  const digest = sha256Digest(data);
  const [c0, c1] = cs64Digest(data, digest);
  const cs64buf = Buffer.alloc(8);
  cs64buf.writeUInt32LE(Number(c0), 0); cs64buf.writeUInt32LE(Number(c1), 4);
  return [cs64buf.toString('hex').toUpperCase(), digest.toString('hex').toUpperCase()];
}

function secMsGec(unixTimestamp) {
  let ticks = unixTimestamp !== undefined ? unixTimestamp : Date.now() / 1000;
  ticks += 11644473600;
  ticks -= ticks % 300;
  ticks *= 1e7;
  const str = ticks.toFixed(0) + TTS_TOKEN;
  const [cs64, sha] = tokenHash(Buffer.from(str, 'ascii'));
  return cs64 + '-' + sha;
}

// Minimal Edge read-aloud TTS client over raw TLS. No dependencies.
'use strict';
const tls = require('tls');
const crypto = require('crypto');


const TTS_HOST = 'speech.platform.bing.com';
const CHROME_VER = '143.0.3650.75';

function hex(n) { return crypto.randomBytes(n).toString('hex'); }
function jsDate() { return new Date().toUTCString().replace('GMT', 'GMT+0000 (Coordinated Universal Time)'); }
function xmlEsc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// Encode one client WebSocket frame (masked, as required of clients).
function wsFrame(payload, opcode) {
  const mask = crypto.randomBytes(4);
  const len = payload.length;
  let head;
  if (len < 126) { head = Buffer.from([0x80 | opcode, 0x80 | len]); }
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | opcode; head[1] = 0x80 | 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | opcode; head[1] = 0x80 | 127; head.writeBigUInt64BE(BigInt(len), 2); }
  const masked = Buffer.from(payload);
  for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i & 3];
  return Buffer.concat([head, mask, masked]);
}

// Incremental server-frame parser (server frames are unmasked).
function frameParser(onFrame) {
  let buf = Buffer.alloc(0);
  return (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      const fin = (buf[0] & 0x80) !== 0;
      const opcode = buf[0] & 0x0f;
      const masked = (buf[1] & 0x80) !== 0; // server must not mask
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      let maskKey = null;
      if (masked) { if (buf.length < off + 4) return; maskKey = buf.slice(off, off + 4); off += 4; }
      if (buf.length < off + len) return;
      let payload = buf.slice(off, off + len);
      if (maskKey) { payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i & 3]; }
      buf = buf.slice(off + len);
      onFrame({ fin, opcode, payload });
    }
  };
}

/**
 * Synthesize text to an mp3 Buffer. Returns { ok, buf, ms } or throws on failure.
 * voice: e.g. 'en-US-EmmaMultilingualNeural'. rate: e.g. '+0%'.
 */
function synthTts(text, voice, rate, timeoutMs) {
  rate = rate || '+0%';
  const deadline = Date.now() + (timeoutMs || 30000);
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const path = '/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=' + TTS_TOKEN
      + '&ConnectionId=' + hex(16) + '&Sec-MS-GEC=' + secMsGec() + '&Sec-MS-GEC-Version=2-' + CHROME_VER;
    const key = crypto.randomBytes(16).toString('base64');
    const sock = tls.connect(443, TTS_HOST, { servername: TTS_HOST });
    const audio = [];
    let handshook = false, turnEnded = false, settled = false;
    let fragments = [];
    const fail = (msg) => { if (!settled) { settled = true; try { sock.destroy(); } catch {} reject(new Error(msg)); } };
    const timer = setInterval(() => {
      if (Date.now() > deadline) { clearInterval(timer); fail('tts timeout'); }
    }, 500);
    const succeed = () => {
      if (settled) return;
      settled = true; clearInterval(timer);
      try { sock.end(); } catch {}
      resolve({ ok: true, buf: Buffer.concat(audio), ms: Date.now() - t0 });
    };
    const parse = frameParser(({ fin, opcode, payload }) => {
      if (opcode === 0x8) { // close
        if (!turnEnded) fail('closed before turn.end'); else succeed();
        return;
      }
      if (opcode === 0x9) { try { sock.write(wsFrame(payload, 0xA)); } catch {} return; } // ping -> pong
      if (opcode === 0x1 || opcode === 0x2 || opcode === 0x0) {
        fragments.push(payload);
        if (!fin) return;
        const full = Buffer.concat(fragments); fragments = [];
        if (full.length >= 2 && full.readUInt16BE(0) <= full.length - 2) {
          // binary message: 2-byte header length, then headers, then body
          const hlen = full.readUInt16BE(0);
          const head = full.slice(2, 2 + hlen).toString('latin1');
          if (head.includes('Path:audio\r\n') || head.startsWith('Path:audio')) {
            const body = full.slice(2 + hlen);
            if (body.length) audio.push(body);
            return;
          }
        }
        const txt = full.toString('utf8');
        if (txt.includes('Path:turn.end')) { turnEnded = true; succeed(); }
        return;
      }
    });
    sock.on('connect', () => {
      const req = 'GET ' + path + ' HTTP/1.1\r\n'
        + 'Host: ' + TTS_HOST + '\r\n'
        + 'Connection: Upgrade\r\n'
        + 'Upgrade: websocket\r\n'
        + 'Sec-WebSocket-Version: 13\r\n'
        + 'Sec-WebSocket-Key: ' + key + '\r\n'
        + 'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + CHROME_VER.split('.')[0] + '.0.0.0 Safari/537.36 Edg/' + CHROME_VER.split('.')[0] + '.0.0.0\r\n'
        + 'Origin: chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold\r\n'
        + 'Accept-Encoding: gzip, deflate, br, zstd\r\n'
        + 'Accept-Language: en-US,en;q=0.9\r\n'
        + 'Cookie: muid=' + hex(16).toUpperCase() + ';\r\n'
        + '\r\n';
      sock.write(req);
    });
    let hsBuf = '';
    sock.on('data', (chunk) => {
      if (!handshook) {
        hsBuf += chunk.toString('latin1');
        const idx = hsBuf.indexOf('\r\n\r\n');
        if (idx === -1) { if (hsBuf.length > 8192) fail('bad handshake'); return; }
        const head = hsBuf.slice(0, idx);
        handshook = true;
        if (!head.startsWith('HTTP/1.1 101')) { fail('handshake: ' + head.split('\r\n')[0]); return; }
        // send speech.config then ssml
        sock.write(wsFrame(Buffer.from(
          'X-Timestamp:' + jsDate() + '\r\n'
          + 'Content-Type:application/json; charset=utf-8\r\n'
          + 'Path:speech.config\r\n\r\n'
          + '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"true","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n', 'utf8'), 0x1));
        const ssml = '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US"><voice name="' + voice + '"><prosody pitch="+0Hz" rate="' + rate + '" volume="+0%">' + xmlEsc(text) + '</prosody></voice></speak>';
        sock.write(wsFrame(Buffer.from(
          'X-RequestId:' + hex(16) + '\r\n'
          + 'Content-Type:application/ssml+xml\r\n'
          + 'X-Timestamp:' + jsDate() + 'Z\r\n'
          + 'Path:ssml\r\n\r\n' + ssml + '\r\n', 'utf8'), 0x1));
        const rest = Buffer.from(hsBuf.slice(idx + 4), 'latin1');
        if (rest.length) parse(rest);
        return;
      }
      parse(chunk);
    });
    sock.on('error', (e) => fail('socket: ' + e.message));
    sock.on('close', () => { if (!settled) { if (turnEnded) succeed(); else fail('closed early'); } });
  });
}


// --- end TTS block

module.exports = { init, handle, VERSION, imageGen };
