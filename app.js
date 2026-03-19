document.addEventListener("DOMContentLoaded", () => {
  const outputElement = document.getElementById("output");
  const runButton = document.getElementById("run-btn");

  const editor = CodeMirror.fromTextArea(document.getElementById("code"), {
    mode: "python",
    theme: "material",
    lineNumbers: true,
    indentUnit: 4,
    smartIndent: true,
    matchBrackets: true,
    autoCloseBrackets: true,
    lineWrapping: true,
  });

  editor.setValue("print('SKYREALX')");

  let pyodideReadyPromise = null;

  async function initPyodideRuntime() {
    if (!pyodideReadyPromise) {
      outputElement.textContent = "> Loading Python runtime...";
      runButton.disabled = true;
      pyodideReadyPromise = loadPyodide({
        stdout: () => {},
        stderr: () => {},
      });
    }

    const pyodide = await pyodideReadyPromise;
    runButton.disabled = false;
    return pyodide;
  }

  function detectInputPrompts(code) {
    const inputPattern = /input\((?:\s*["'`](.*?)["'`])?\s*\)/g;
    return [...code.matchAll(inputPattern)].map((match, index) => {
      const prompt = (match[1] || `Input ${index + 1}`).trim();
      return prompt || `Input ${index + 1}`;
    });
  }

  function showInputFields(prompts) {
    outputElement.innerHTML = "<h3>Provide Input:</h3>";

    const inputsContainer = document.createElement("div");
    inputsContainer.classList.add("inputs-container");

    prompts.forEach((prompt, index) => {
      const inputGroup = document.createElement("div");
      inputGroup.classList.add("input-group");

      const label = document.createElement("label");
      label.setAttribute("for", `input-${index}`);
      label.textContent = prompt;

      const input = document.createElement("input");
      input.type = "text";
      input.id = `input-${index}`;
      input.classList.add("user-input");

      inputGroup.appendChild(label);
      inputGroup.appendChild(input);
      inputsContainer.appendChild(inputGroup);
    });

    outputElement.appendChild(inputsContainer);

    const submitButton = document.createElement("button");
    submitButton.id = "submit-inputs-btn";
    submitButton.textContent = "Submit Inputs";
    outputElement.appendChild(submitButton);

    submitButton.addEventListener("click", async () => {
      const inputs = Array.from(document.querySelectorAll(".user-input")).map(
        (input) => input.value
      );
      await executeCode(editor.getValue(), inputs);
    });
  }

  async function executeCode(code, inputs = []) {
    runButton.disabled = true;
    outputElement.textContent = "> Running...";

    try {
      const pyodide = await initPyodideRuntime();

      pyodide.globals.set("__js_inputs", inputs);

      const wrappedCode = `
import sys
import io
import builtins
import traceback

_inputs = list(__js_inputs.to_py())
_input_index = 0


def __custom_input(prompt=""):
    global _input_index
    if _input_index >= len(_inputs):
        raise EOFError("Not enough input values provided")
    value = _inputs[_input_index]
    _input_index += 1
    return value

_stdout = io.StringIO()
_stderr = io.StringIO()
_old_stdout = sys.stdout
_old_stderr = sys.stderr
_old_input = builtins.input

sys.stdout = _stdout
sys.stderr = _stderr
builtins.input = __custom_input

try:
${code
  .split("\n")
  .map((line) => `    ${line}`)
  .join("\n")}
except Exception:
    traceback.print_exc()
finally:
    sys.stdout = _old_stdout
    sys.stderr = _old_stderr
    builtins.input = _old_input

_output = _stdout.getvalue() + _stderr.getvalue()
_output
      `;

      const result = await pyodide.runPythonAsync(wrappedCode);
      const text = String(result || "").trim();
      outputElement.textContent = text ? `> ${text}` : "> No output";
    } catch (error) {
      outputElement.textContent = `🔴 Error: ${error.message}`;
    } finally {
      runButton.disabled = false;
    }
  }

  async function compileCode() {
    const code = editor.getValue();
    const prompts = detectInputPrompts(code);

    if (prompts.length > 0) {
      showInputFields(prompts);
      return;
    }

    await executeCode(code);
  }

  runButton.addEventListener("click", compileCode);

  initPyodideRuntime().catch((error) => {
    outputElement.textContent = `🔴 Failed to load Python runtime: ${error.message}`;
    runButton.disabled = true;
  });
});