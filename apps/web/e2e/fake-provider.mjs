import http from "node:http";
const ANS = "## Torque\n\nTorque is $\\tau = r F$.\n\n$$\n\\tau = r \\times F\n$$\n\n- Longer lever arm gives more torque.\n";
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    let sys = "";
    try { sys = JSON.parse(body).messages?.[0]?.content || ""; } catch {}
    let chunks;
    if (sys.includes("You update study notes")) {
      const m = body.match(/page ([0-9a-f-]{36})/);
      const pid = m ? m[1] : "missing";
      chunks = [JSON.stringify({ ops: [
        { op: "insert", parentId: pid, type: "heading", payload: { text: "Torque", level: 2 } },
        { op: "insert", parentId: pid, type: "paragraph", payload: { text: "Torque is the turning effect of a force." } },
        { op: "insert", parentId: pid, type: "equation", payload: { latex: "\\tau = r \\times F" } },
      ]})];
    } else if (sys.includes("You create short study flashcards")) {
      chunks = [JSON.stringify({ cards: [{ topic: "Torque", front: "What is torque?", back: "r cross F" }] })];
    } else {
      chunks = ANS.match(/.{1,16}/gs) || [ANS];
    }
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    for (const c of chunks) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`);
    res.end("data: [DONE]\n\n");
  });
});
server.listen(11434, "127.0.0.1", () => console.log("fake provider on :11434"));
