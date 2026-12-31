import type { ScenarioPresentation } from '@/types/presentation';
export type { ScenarioPresentation } from '@/types/presentation';

export const presentation: ScenarioPresentation = {
  "id": "real-estate-follow-up",
  "name": "Real Estate Follow-Up Assistant",
  "purpose": "Bay Area and NY/NJ home search and simulated tours",
  "summary": "Compare sample homes, save favorites and plan a tour with Riley.",
  "featuresHeading": "In this conversation",
  "features": [
    {
      "icon": "house",
      "title": "Home search & listing comparisons"
    },
    {
      "icon": "calendarClock",
      "title": "Future demo viewing times"
    },
    {
      "icon": "clipboardCheck",
      "title": "Simulated viewing recap"
    }
  ],
  "builtWith": [
    "Agora Conversational AI",
    "Agents SDK",
    "Next.js"
  ],
  "startLabel": "Talk to Riley",
  "boundaryShort": "Simulation only. No real viewing, lead or calendar entry is saved.",
  "outcomes": [
    {
      "id": "helpful",
      "label": "The conversation helped"
    },
    {
      "id": "needs-guidance",
      "label": "I need more guidance"
    }
  ],
  "developer": {
    "sourceUrl": "https://github.com/AgoraIO-Community/agora-rental-follow-up-demo",
    "configurationNote": "Keep any CLI-generated .env.local. Doctor checks for the App ID and server-only App Certificate. For voice tools, enable RTC, RTM and Conversational AI and set AGENT_TOOL_SERVER_URL to this app’s public HTTPS origin. Without it Riley gives general advice only.",
    "runCommand": "pnpm install --frozen-lockfile\npnpm run doctor\npnpm run dev",
    "assistantPrompt": "Help me create and run the Real Estate Follow-Up Assistant using Agora CLI.\n\nCheck that Agora CLI is installed and ready. If installation or an upgrade is needed, ask before proceeding. Guide me through browser login when required.\n\nGet the recipe details:\nagora recipes show agora-rental-follow-up-demo --json\n\nRead its implementation guide:\nhttps://raw.githubusercontent.com/AgoraIO-Community/agora-rental-follow-up-demo/main/RECIPE.md\n\nReference source:\nhttps://github.com/AgoraIO-Community/agora-rental-follow-up-demo\n\nBefore initialization, confirm which Agora project to use. Ask before creating a new Agora project.\n\nInitialize the app in a new or empty directory. Replace <confirmed-project-id> with the actual ID of the project confirmed above before running:\nagora init my-homes-app --recipe agora-rental-follow-up-demo --project <confirmed-project-id> --json\n\nLet the CLI configure the credentials. Never print the App Certificate in chat or expose it in browser code.\n\nUse Node.js 24 and pnpm 9.15.9. Keep the generated .env.local. Run these commands:\ncd my-homes-app\npnpm install --frozen-lockfile\npnpm run doctor\npnpm run dev\n\nCheck RTC, Signaling (RTM) and Conversational AI. Voice tools need AGENT_TOOL_SERVER_URL pointing to this app’s public HTTPS origin. Without it Riley gives general advice only.\n\nProvide the local URL and guide me through microphone access. Help me test this request:\n\"Show me South Bay homes under $1,500,000 with at least three bedrooms.\"\n\nReport what was verified and what still needs testing. Follow the capabilities and limits in the implementation guide; do not claim external actions were completed without verification.",
    "docsUrl": "https://docs.agora.io/en/ai/build/build-server-client",
    "sdkUrl": "https://github.com/AgoraIO/agora-agents-ts",
    "consoleUrl": "https://console.agora.io/",
    "cliUrl": "https://github.com/AgoraIO/cli",
    "extensionPoints": [
      {
        "title": "Change the conversation",
        "path": "lib/agent-config.ts"
      },
      {
        "title": "Choose models and voice",
        "path": "lib/runtime-profile.ts"
      },
      {
        "title": "Adapt scenario UI copy",
        "path": "lib/presentation.ts"
      }
    ],
    "createCommand": "npx agora-rental-follow-up-demo@latest my-homes-app\ncd my-homes-app",
    "testRequest": "Show me South Bay homes under $1,500,000 with at least three bedrooms."
  }
};

export function getScenarioPresentation(): ScenarioPresentation { return presentation; }
