import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

interface AgentInput {
  task: string;
  schema?: {
    fields: Array<{
      name: string;
      type: string;
      description?: string;
      required?: boolean;
    }>;
  };
  instructionId?: string;
}

interface AgentResult {
  success: boolean;
  data?: any;
  screenshots?: string[];
  error?: string;
  steps?: string[];
}

export async function POST(request: NextRequest) {
  try {
    const body: AgentInput = await request.json();

    if (!body.task) {
      return NextResponse.json(
        { success: false, error: "No task provided" },
        { status: 400 }
      );
    }

    // Run the Python agent script
    const result = await runPythonAgent(body);

    return NextResponse.json(result);
  } catch (error) {
    console.error("Agent API error:", error);
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}

async function runPythonAgent(input: AgentInput): Promise<AgentResult> {
  const projectRoot = process.cwd();

  // Use bash to activate venv and run script
  const inputJson = JSON.stringify(input).replace(/'/g, "'\\''");
  const command = `cd "${projectRoot}" && source .venv/bin/activate && python scripts/run_agent.py '${inputJson}'`;

  try {
    const { stdout, stderr } = await execAsync(command, {
      cwd: projectRoot,
      timeout: 120000, // 2 minute timeout
      shell: "/bin/bash",
    });

    if (stderr) {
      console.error("Agent stderr:", stderr);
    }

    try {
      return JSON.parse(stdout);
    } catch (e) {
      return {
        success: false,
        error: `Failed to parse agent output: ${stdout}`,
        steps: [],
      };
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message || String(error),
      steps: [],
    };
  }
}
