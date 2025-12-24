#!/usr/bin/env python3
"""
CUA Agent Runner - executes extraction tasks based on instructions.
Called by the Next.js API with JSON input/output.

Usage:
  python scripts/run_agent.py '{"task": "...", "schema": {...}}'
"""

import asyncio
import json
import sys
import os
from pathlib import Path

# Add project root to path
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

# Load environment variables from .env.local
from dotenv import load_dotenv
load_dotenv(project_root / ".env.local")


async def run_extraction_agent(task: str, schema: dict = None):
    """
    Run the CUA agent to extract data based on instructions.

    Args:
        task: Natural language task description
        schema: Optional schema defining what fields to extract

    Returns:
        dict with extracted data and metadata
    """
    from computer import Computer
    from agent import ComputerAgent

    result = {
        "success": False,
        "data": None,
        "screenshots": [],
        "error": None,
        "steps": []
    }

    try:
        # Initialize computer connection
        computer = Computer(use_host_computer_server=True)
        await computer.run()
        result["steps"].append("Connected to computer")

        # Build the extraction prompt
        extraction_prompt = build_extraction_prompt(task, schema)

        # Initialize agent
        agent = ComputerAgent(
            model="anthropic/claude-sonnet-4-5-20250929",
            tools=[computer],
            max_trajectory_budget=5.0  # Allow more steps for complex tasks
        )
        result["steps"].append("Agent initialized")

        # Run the agent
        messages = [{"role": "user", "content": extraction_prompt}]

        extracted_data = None

        async for step_result in agent.run(messages):
            if "output" in step_result:
                for item in step_result["output"]:
                    if item.get("type") == "message":
                        content = item.get("content", [])
                        for c in content:
                            if c.get("type") == "text":
                                text = c.get("text", "")
                                # Try to parse JSON from response
                                extracted_data = try_extract_json(text)
                                if extracted_data:
                                    result["steps"].append(f"Extracted data: {json.dumps(extracted_data)[:100]}...")

        await computer.disconnect()
        result["steps"].append("Disconnected from computer")

        if extracted_data:
            result["success"] = True
            result["data"] = extracted_data
        else:
            result["error"] = "No data extracted"

    except Exception as e:
        result["error"] = str(e)
        result["steps"].append(f"Error: {str(e)}")

    return result


def build_extraction_prompt(task: str, schema: dict = None) -> str:
    """Build a prompt for the agent based on task and schema."""

    prompt = f"""You are a data extraction agent. Your task is:

{task}

"""

    if schema and schema.get("fields"):
        prompt += """
Extract the following fields:
"""
        for field in schema["fields"]:
            field_name = field.get("name") or field.get("field")
            field_type = field.get("type", "string")
            field_desc = field.get("description", "")
            required = "required" if field.get("required", False) else "optional"
            prompt += f"- {field_name} ({field_type}, {required}): {field_desc}\n"

    prompt += """

Instructions:
1. Take a screenshot to see the current screen
2. Navigate to the appropriate application/website if needed
3. Find and extract the requested data
4. Return your findings as valid JSON

Format your final response as JSON like this:
```json
{
  "extracted": [
    {
      "field1": "value1",
      "field2": "value2"
    }
  ],
  "source": "Description of where you found this",
  "confidence": 0.9
}
```

Begin!
"""
    return prompt


def try_extract_json(text: str) -> dict:
    """Try to extract JSON from text response."""
    import re

    # Try to find JSON block
    json_match = re.search(r'```json\s*([\s\S]*?)\s*```', text)
    if json_match:
        try:
            return json.loads(json_match.group(1))
        except json.JSONDecodeError:
            pass

    # Try to find raw JSON object
    json_match = re.search(r'\{[\s\S]*\}', text)
    if json_match:
        try:
            return json.loads(json_match.group(0))
        except json.JSONDecodeError:
            pass

    return None


async def main():
    """Main entry point - reads JSON input from args or stdin."""

    # Get input
    if len(sys.argv) > 1:
        input_json = sys.argv[1]
    else:
        input_json = sys.stdin.read()

    try:
        params = json.loads(input_json)
    except json.JSONDecodeError as e:
        print(json.dumps({"success": False, "error": f"Invalid JSON input: {e}"}))
        sys.exit(1)

    task = params.get("task", "")
    schema = params.get("schema")

    if not task:
        print(json.dumps({"success": False, "error": "No task provided"}))
        sys.exit(1)

    # Run the agent
    result = await run_extraction_agent(task, schema)

    # Output result as JSON
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
