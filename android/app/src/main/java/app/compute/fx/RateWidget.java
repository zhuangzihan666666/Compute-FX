package app.compute.fx;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class RateWidget extends AppWidgetProvider {
    private static final int[] ROWS = {R.id.first, R.id.second, R.id.third};

    private static SharedPreferences cache(Context context) {
        return context.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static void save(Context context, String data) {
        if (data == null || data.length() > 512) return;
        try {
            JSONObject snapshot = new JSONObject(data);
            String date = snapshot.getString("date");
            String label = snapshot.getString("label");
            JSONArray quotes = snapshot.getJSONArray("quotes");
            if (!date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}") || label.length() > 24 ||
                    quotes.length() < 1 || quotes.length() > ROWS.length) return;

            // 只保存单位报价和出处，不保存整份页面状态。列表缩短时一起清掉旧行。
            SharedPreferences.Editor edit = cache(context).edit().clear();
            for (int i = 0; i < quotes.length(); i++) {
                String quote = quotes.getString(i);
                if (!quote.matches("1 [A-Z]{3} ≈ [0-9.]+ [A-Z]{3}")) return;
                edit.putString("quote" + i, quote);
            }
            edit.putString("source", label + " · " + date).apply();
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            render(context, manager, manager.getAppWidgetIds(new ComponentName(context, RateWidget.class)));
        } catch (JSONException ignored) {
            // 不完整的同步消息不能替换上次可用的桌面报价。
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context, manager, ids);
    }

    private static void render(Context context, AppWidgetManager manager, int[] ids) {
        if (ids.length == 0) return;
        SharedPreferences prefs = cache(context);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.rate_widget);
        for (int i = 0; i < ROWS.length; i++) {
            String quote = prefs.getString("quote" + i, null);
            views.setViewVisibility(ROWS[i], quote != null || i == 0 ? View.VISIBLE : View.GONE);
            views.setTextViewText(ROWS[i], quote != null ? quote : "轻点同步常用汇率");
        }
        views.setTextViewText(R.id.source, prefs.getString("source", "跟随主页币种顺序"));
        Intent open = new Intent(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        views.setOnClickPendingIntent(R.id.widget, PendingIntent.getActivity(context, 0, open,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        manager.updateAppWidget(ids, views);
    }
}
