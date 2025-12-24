#!/usr/bin/env python3
"""
Test script for CUA SDK.
Run with: source .venv/bin/activate && python scripts/test_cua.py
"""

import asyncio
import os
import sys
from pathlib import Path

# Add project root to path
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root))

# Load environment variables from .env.local
from dotenv import load_dotenv
load_dotenv(project_root / ".env.local")

async def test_basic():
    """Test basic CUA functionality."""
    print("=" * 50)
    print("CUA SDK Test")
    print("=" * 50)

    # Check API key
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        print("❌ ANTHROPIC_API_KEY not set in .env.local")
        return False
    print(f"✅ ANTHROPIC_API_KEY found: {api_key[:20]}...")

    # Test imports
    print("\n📦 Testing imports...")
    try:
        from computer import Computer
        print("  ✅ computer.Computer imported")
    except ImportError as e:
        print(f"  ❌ Failed to import Computer: {e}")
        return False

    try:
        from agent import ComputerAgent
        print("  ✅ agent.ComputerAgent imported")
    except ImportError as e:
        print(f"  ❌ Failed to import ComputerAgent: {e}")
        return False

    print("\n🖥️  Testing Computer (host desktop)...")
    print("   Note: This requires computer_server to be running")
    print("   Run in another terminal: python -m computer_server")

    try:
        # Initialize computer with host desktop
        computer = Computer(use_host_computer_server=True)
        await computer.run()
        print("  ✅ Computer connected to host desktop")

        # Try taking a screenshot
        print("\n📸 Taking screenshot...")
        screenshot = await computer.interface.screenshot()
        if screenshot:
            print(f"  ✅ Screenshot taken! Size: {len(screenshot) if isinstance(screenshot, bytes) else 'base64'}")
        else:
            print("  ⚠️  Screenshot returned None")

        await computer.disconnect()
        print("  ✅ Computer disconnected")

    except Exception as e:
        print(f"  ❌ Computer test failed: {e}")
        print("\n💡 Make sure to run 'python -m computer_server' first!")
        return False

    print("\n" + "=" * 50)
    print("All tests passed! ✅")
    print("=" * 50)
    return True


async def test_agent():
    """Test CUA Agent with a simple task."""
    print("\n🤖 Testing ComputerAgent...")

    from computer import Computer
    from agent import ComputerAgent

    try:
        # Initialize computer
        computer = Computer(use_host_computer_server=True)
        await computer.run()

        # Initialize agent
        agent = ComputerAgent(
            model="anthropic/claude-sonnet-4-5-20250929",
            tools=[computer],
            max_trajectory_budget=1.0  # Low budget for test
        )

        print("  ✅ Agent initialized")

        # Run a simple task
        messages = [{"role": "user", "content": "Take a screenshot and describe what you see in 1 sentence."}]

        print("\n📝 Running agent task: 'Take a screenshot and describe what you see'")
        async for result in agent.run(messages):
            if "output" in result:
                for item in result["output"]:
                    if item.get("type") == "message":
                        content = item.get("content", [])
                        for c in content:
                            if c.get("type") == "text":
                                print(f"\n🤖 Agent response: {c.get('text', '')[:200]}...")

        await computer.disconnect()
        print("\n✅ Agent test completed!")

    except Exception as e:
        print(f"  ❌ Agent test failed: {e}")
        import traceback
        traceback.print_exc()
        return False

    return True


if __name__ == "__main__":
    import sys

    # Run basic test first
    success = asyncio.run(test_basic())

    if success and "--agent" in sys.argv:
        # Run agent test if requested
        asyncio.run(test_agent())
