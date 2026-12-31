package app.compute.fx;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public class RateWidget extends AppWidgetProvider {
    private static final int[] ROWS = {R.id.first, R.id.second};

    // Android 通过不同的 Provider 声明默认网格尺寸。保留原组件名，让旧版四列小部件可直接升级。
    public static final class Wide extends RateWidget {}

    static boolean requestPin(Context context, int columns) {
        if (columns != 4 && columns != 5) return false;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        try {
            if (!manager.isRequestPinAppWidgetSupported()) return false;
            ComponentName provider = new ComponentName(context, columns == 5 ? Wide.class : RateWidget.class);
            Bundle extras = new Bundle();
            extras.putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW, views(context));
            // 返回 true 仅表示桌面接受了请求。是否添加由系统确认框决定，不能直接提示添加成功。
            return manager.requestPinAppWidget(provider, extras, null);
        } catch (IllegalStateException | SecurityException | IllegalArgumentException ex) {
            // 锁屏、切到后台或桌面策略禁止时，让页面给出手动添加路径。
            return false;
        }
    }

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
                    quotes.length() != ROWS.length) return;

            // 只保存两条单位报价和出处，升级时清掉旧版的第三行。
            SharedPreferences.Editor edit = cache(context).edit().clear();
            for (int i = 0; i < quotes.length(); i++) {
                String quote = quotes.getString(i);
                if (!quote.matches("1 [A-Z]{3} ≈ [0-9.]+ [A-Z]{3}|[A-Z]{3} → [A-Z]{3} 暂无汇率")) return;
                edit.putString("quote" + i, quote);
            }
            edit.putString("source", label + " · " + date).apply();
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            render(context, manager, manager.getAppWidgetIds(new ComponentName(context, RateWidget.class)));
            render(context, manager, manager.getAppWidgetIds(new ComponentName(context, Wide.class)));
        } catch (JSONException ignored) {
            // 不完整的同步消息不能替换上次可用的桌面报价。
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context, manager, ids);
    }

    private static void render(Context context, AppWidgetManager manager, int[] ids) {
        if (ids.length > 0) manager.updateAppWidget(ids, views(context));
    }

    private static RemoteViews views(Context context) {
        SharedPreferences prefs = cache(context);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.rate_widget);
        for (int i = 0; i < ROWS.length; i++) {
            String quote = prefs.getString("quote" + i, null);
            views.setViewVisibility(ROWS[i], quote != null || i == 0 ? View.VISIBLE : View.GONE);
            views.setTextViewText(ROWS[i], quote != null ? quote : "轻点同步常用汇率");
        }
        views.setTextViewText(R.id.source, prefs.getString("source", "打开应用自定义两组币种"));
        Intent open = new Intent(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        views.setOnClickPendingIntent(R.id.widget, PendingIntent.getActivity(context, 0, open,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return views;
    }
}
