const jsonHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
export function createCommandPlanHandler({
  origins,
  authorize,
  reserve,
  complete,
  configured,
}) {
  return async (req) => {
    const origin = req.headers.get("origin");
    const cors =
      origin && origins.includes(origin)
        ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" }
        : {};
    const reply = (body, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...jsonHeaders, ...cors },
      });
    if (origin && !origins.includes(origin))
      return reply({ error: "Bu kaynaktan erişime izin verilmiyor." }, 403);
    if (req.method === "OPTIONS")
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers":
            "authorization, apikey, content-type, x-client-info",
        },
      });
    if (req.method !== "POST")
      return reply(
        { error: "Yalnızca görev analizi isteği kabul edilir." },
        405,
      );
    const token = req.headers.get("authorization") || "";
    if (!/^Bearer \S+$/i.test(token))
      return reply({ error: "ERP oturumu gerekli." }, 401);
    try {
      const context = await authorize(token);
      if (!context || context.role === "izleyici")
        return reply({ error: "Görev oluşturma yetkisi gerekli." }, 403);
      if (Number(req.headers.get("content-length") || 0) > 64000)
        return reply({ error: "Talimat çok uzun." }, 413);
      const reader = req.body?.getReader();
      if (!reader) return reply({ error: "Talimat bulunamadı." }, 400);
      const chunks = [];
      let size = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 64000) {
          await reader.cancel();
          return reply({ error: "Talimat çok uzun." }, 413);
        }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.length;
      }
      let body;
      try {
        body = JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        return reply({ error: "Talimat biçimi geçersiz." }, 400);
      }
      if (
        typeof body.command !== "string" ||
        !body.command.trim() ||
        body.command.length > 12000 ||
        Object.keys(body).some((k) => k !== "command")
      )
        return reply(
          { error: "1–12.000 karakter arasında bir talimat yazın." },
          400,
        );
      if (!configured)
        return reply(
          {
            code: "AI_UNAVAILABLE",
            error: "Gelişmiş talimat analizi şu anda kullanılamıyor.",
          },
          503,
        );
      if (!(await reserve(token)))
        return reply(
          {
            error:
              "Kısa sürede çok fazla analiz yapıldı. Birkaç dakika sonra yeniden deneyin.",
          },
          429,
        );
      let plan;
      try {
        plan = await complete(body.command, context);
      } catch {
        return reply(
          {
            code: "AI_UNAVAILABLE",
            error:
              "Gelişmiş analiz tamamlanamadı. Talimatı kontrol ederek devam edebilirsiniz.",
          },
          503,
        );
      }
      // Never return an arbitrary model object or execute a model-generated action.
      const people = new Set(context.members.map((m) => m.id)),
        projects = new Set(context.projects.map((p) => p.id));
      if (
        !Array.isArray(plan.tasks) ||
        (!plan.tasks.length && !plan.questions?.length) ||
        plan.tasks.length > 50
      )
        return reply(
          {
            error:
              "Talimat içinde 1–50 görev bulunmalı veya açıklama istenmeli.",
          },
          422,
        );
      const validDate = (s) =>
        /^\d{4}-\d{2}-\d{2}$/.test(s) &&
        Number.isFinite(Date.parse(s)) &&
        new Date(s).toISOString().slice(0, 10) === s;
      if (
        plan.tasks.some(
          (t) =>
            typeof t.title !== "string" ||
            !t.title.trim() ||
            t.title.length > 500 ||
            (t.assignee !== null && !people.has(t.assignee)) ||
            (t.project !== null && !projects.has(t.project)) ||
            (t.due !== null && !validDate(t.due)) ||
            !["none", "low", "medium", "high", "urgent"].includes(t.priority),
        )
      )
        return reply(
          {
            error:
              "Önerilen görev alanları doğrulanamadı. Talimatı daha açık yazın.",
          },
          422,
        );
      return reply({
        tasks: plan.tasks.map((t) => ({
          title: t.title.trim(),
          assignee: t.assignee,
          project: t.project,
          due: t.due,
          priority: t.priority,
          yearUnspecified: !!t.yearUnspecified,
        })),
        yearMissing: !!plan.yearMissing,
        noDeadline: !!plan.noDeadline,
        questions: (plan.questions || [])
          .filter((q) => typeof q === "string" && q.length <= 500)
          .slice(0, 8),
        warnings: [],
      });
    } catch {
      return reply(
        { error: "ERP oturumu veya görev kapsamı doğrulanamadı." },
        403,
      );
    }
  };
}
