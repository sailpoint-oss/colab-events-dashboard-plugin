package dev.shandeep.EventsDashboardPlugin;

import sailpoint.api.SailPointContext;
import sailpoint.object.Attributes;
import sailpoint.object.Filter;
import sailpoint.object.Identity;
import sailpoint.object.IdentityRequest;
import sailpoint.object.IdentityRequest.CompletionStatus;
import sailpoint.object.QueryOptions;
import sailpoint.object.TaskResult;
import sailpoint.rest.plugin.AllowAll;
import sailpoint.rest.plugin.BasePluginResource;
import sailpoint.tools.GeneralException;
import sailpoint.tools.Util;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.DatabaseMetaData;
import java.text.SimpleDateFormat;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import java.util.TreeSet;

import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.Response;

import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;

/**
 * The REST resource for analytics.
 * Version - 2.0
 * Supported IdentityIQ - 9.0 (Tomcat 10 / 11)
 * @author Shandeep Srinivas <https://shandeep.dev>
 */

@AllowAll
@Path("EventsDashboardPlugin")
public class EventsDashboardPluginRest extends BasePluginResource {
    private static final String RIGHT_FULL_ACCESS = "EventsDashboardPluginAccess";
    private static final String RIGHT_SELF_ACCESS = "EventsDashboardPluginAccessSelf";
    private static Log log = LogFactory.getLog("dev.shandeep.EDP.EventsDashboardPluginRest");

    @Override
    public String getPluginName() {
        return "EventsDashboardPlugin";
    }

    /**
     * Authorizes the caller against full or self-only plugin rights.
     * Returns {@code null} for full access, or the caller's Identity ID for self-only access.
     */
    private String authorizeAndGetSelfFilterUserId() throws GeneralException {
        Identity loggedInUser = getLoggedInUser();
        if (loggedInUser == null) {
            throw new WebApplicationException(Response.Status.FORBIDDEN);
        }
        Identity.CapabilityManager capabilityManager = loggedInUser.getCapabilityManager();
        if (capabilityManager != null
                && (capabilityManager.hasCapability("SystemAdministrator")
                        || capabilityManager.hasRight(RIGHT_FULL_ACCESS))) {
            return null;
        }
        if (capabilityManager != null && capabilityManager.hasRight(RIGHT_SELF_ACCESS)) {
            return loggedInUser.getId();
        }
        throw new WebApplicationException(Response.Status.FORBIDDEN);
    }

    @GET
    @Path("getUniqueEvents")
    @Produces({ "application/json" })
    public Map<String, Object> getUniqueEvents() throws Exception {
        String selfUserId = authorizeAndGetSelfFilterUserId();

        Map<String, Object> returnMap = new HashMap<String, Object>();
        returnMap.put("hideTables", getSettingBool("hideTables"));
        Set<String> uniqueIdentityRequestTypes = new TreeSet<String>();

        String selectedEvents = getSettingString("selectedEvents");
        if (Util.isNotNullOrEmpty(selectedEvents)) {
            String[] selectedEventsArray = selectedEvents.split(",");
            for (String e : selectedEventsArray) {
                uniqueIdentityRequestTypes.add(e.trim());
            }
            returnMap.put("Events", (List<String>) new ArrayList<String>(uniqueIdentityRequestTypes));
            //return returnMap;
        }
        String defaultEvents = getSettingString("defaultEvents");
        if (Util.isNotNullOrEmpty(defaultEvents)) {
            Set<String> uniqueDefaultEvents = new TreeSet<String>();
            String[] defaultEventsArray = defaultEvents.split(",");
            for (String e : defaultEventsArray) {
                uniqueDefaultEvents.add(e.trim());
            }
            returnMap.put("DefaultEvents", (List<String>) new ArrayList<String>(uniqueDefaultEvents));
            //return returnMap;
        }
        if(Util.isNotNullOrEmpty(selectedEvents)) {
            return returnMap;
        }
        SailPointContext context = getContext();
        QueryOptions identityRequestQueryOptions = new QueryOptions();
        identityRequestQueryOptions.setDistinct(true);
        identityRequestQueryOptions.addFilter(Filter.notnull("type"));
        identityRequestQueryOptions.add(
                Filter.or(Filter.eq("targetClass", "Identity"), Filter.eq("targetClass", "sailpoint.object.Identity")));
        if (Util.isNotNullOrEmpty(selfUserId)) {
            identityRequestQueryOptions.add(
                    Filter.or(Filter.eq("targetId", selfUserId), Filter.eq("requesterId", selfUserId)));
        }

        Iterator<Object[]> identityRequestIterator = context.search(IdentityRequest.class, identityRequestQueryOptions,
                "type");

        while (identityRequestIterator.hasNext()) {
            Object[] objArray = (Object[]) identityRequestIterator.next();
            if (objArray.length > 0 && objArray[0] != null) {
                uniqueIdentityRequestTypes.add(objArray[0].toString());
            }
        }
        Util.flushIterator(identityRequestIterator);

        returnMap.put("Events", (List<String>) new ArrayList<String>(uniqueIdentityRequestTypes));
        return returnMap;
    }

    @GET
    @Path("getAllEvents")
    @Produces({ "application/json" })
    public Map<String, List<Map<String, String>>> getAllEvents(@QueryParam("event") String event,
            @DefaultValue("100") @QueryParam("limit") int limit)
            throws Exception {
        String selfUserId = authorizeAndGetSelfFilterUserId();
        SailPointContext context = getContext();
        SimpleDateFormat sdf = new SimpleDateFormat("dd/MM/yyyy 'at' hh:mm:ss a z");
        Map<String, List<Map<String, String>>> returnMap = new HashMap<String, List<Map<String, String>>>();
        log.debug("Received event parameter: " + (event != null ? event : "no event specified"));
        List<String> eventsToProcess = new ArrayList<String>();
        if (Util.isNotNullOrEmpty(event)) {
            eventsToProcess.add(event);
        } else {
            @SuppressWarnings("unchecked")
            List<String> allEvents = (List<String>) getUniqueEvents().get("Events");
            if (allEvents != null) {
                eventsToProcess.addAll(allEvents);
            }
        }

        for (String eventName : eventsToProcess) {
            List<Map<String, String>> events = new ArrayList<Map<String, String>>();

            QueryOptions identityRequestQueryOptions = buildEventBaseQuery(eventName, selfUserId);
            identityRequestQueryOptions.setResultLimit(limit);
            identityRequestQueryOptions.addOrdering("created", false);
            // type - eventName
            // targetId - Identity ID
            // name - IdentityRequest ID
            // created - created in unix time
            // completionStatus - IdentityRequest Status

            Iterator<Object[]> identityRequestIterator = context.search(IdentityRequest.class,
                    identityRequestQueryOptions,
                    "type, targetId, name, created, completionStatus, endDate, requesterDisplayName, requesterId");
            while (identityRequestIterator.hasNext()) {
                Object[] objArray = (Object[]) identityRequestIterator.next();
                if (objArray.length > 0) {
                    events.add(buildEventDetailMap(context, sdf, objArray));
                }
            }
            Util.flushIterator(identityRequestIterator);
            returnMap.put(eventName, events);
        }
        return returnMap;
    }

    @GET
    @Path("getEventWithFilter")
    @Produces({ "application/json" })
    public Map<String, List<Map<String, String>>> getEventWithFilter(@QueryParam("event") String event,
            @QueryParam("limit") int limit, @QueryParam("page") int page,
            @QueryParam("startDate") String startDate, @QueryParam("endDate") String endDate,
            @QueryParam("status") String status, @QueryParam("search") String search,
            @DefaultValue("UTC") @QueryParam("timeZone") String timeZone)
            throws Exception {
        String selfUserId = authorizeAndGetSelfFilterUserId();
        log.debug("Starting getEventWithFilter Method");
        SailPointContext context = getContext();

        LocalDate startDateLocal = LocalDate.parse(startDate);
        LocalDate endDateLocal = LocalDate.parse(endDate);
        ZoneId zone = resolveZoneId(timeZone);

        Date startDateObj = Date.from(startDateLocal.atStartOfDay(zone).toInstant());
        Date endDateObj = Date.from(endDateLocal.atTime(LocalTime.of(23, 59, 59, 999000000)).atZone(zone).toInstant());

        SimpleDateFormat sdf = new SimpleDateFormat("dd/MM/yyyy 'at' hh:mm:ss a z");
        Map<String, List<Map<String, String>>> returnMap = new HashMap<String, List<Map<String, String>>>();
        List<Map<String, String>> events = new ArrayList<Map<String, String>>();

        QueryOptions identityRequestQueryOptions = buildEventBaseQuery(event, selfUserId);
        identityRequestQueryOptions.add(Filter.ge("created", startDateObj));
        identityRequestQueryOptions.add(Filter.le("created", endDateObj));

        if (Util.isNotNullOrEmpty(status) && !"ALL".equalsIgnoreCase(status.trim())) {
            String s = status.trim();
            if ("IN_PROGRESS".equalsIgnoreCase(s)) {
                identityRequestQueryOptions.add(Filter.or(
                        Filter.isnull("completionStatus"),
                        Filter.eq("completionStatus", CompletionStatus.Pending),
                        Filter.eq("completionStatus", CompletionStatus.Incomplete)));
            } else if ("Pending".equalsIgnoreCase(s)) {
                identityRequestQueryOptions.add(Filter.or(
                        Filter.isnull("completionStatus"),
                        Filter.eq("completionStatus", CompletionStatus.Pending)));
            } else {
                identityRequestQueryOptions.add(Filter.eq("completionStatus", CompletionStatus.valueOf(s)));
            }
        }

        if (Util.isNotNullOrEmpty(search)) {
            String term = search.trim();
            identityRequestQueryOptions.add(Filter.or(
                    Filter.like("name", term, Filter.MatchMode.ANYWHERE),
                    Filter.like("targetDisplayName", term, Filter.MatchMode.ANYWHERE),
                    Filter.like("requesterDisplayName", term, Filter.MatchMode.ANYWHERE)));
        }

        if (limit > 0 && page > 0) {
            identityRequestQueryOptions.setResultLimit(limit * page);
        }
        identityRequestQueryOptions.addOrdering("created", false);

        int elementsToSkip = limit * (page - 1);
        Iterator<Object[]> identityRequestIterator = context.search(IdentityRequest.class,
                identityRequestQueryOptions,
                "type, targetId, name, created, completionStatus, endDate, requesterDisplayName, requesterId");
        while (identityRequestIterator.hasNext()) {
            Object[] objArray = (Object[]) identityRequestIterator.next();
            if (objArray.length > 0) {
                events.add(buildEventDetailMap(context, sdf, objArray));
            }
        }
        Util.flushIterator(identityRequestIterator);

        if (events.size() >= elementsToSkip && limit > 0 && page > 0) {
            events = events.subList(elementsToSkip, events.size());
            if (events.size() > limit) {
                events = events.subList(0, limit);
            }
        } else if (limit > 0 && page > 0 && events.size() < elementsToSkip) {
            events = new ArrayList<Map<String, String>>();
        }
        returnMap.put(event, events);
        return returnMap;
    }

    private Map<String, String> buildEventDetailMap(SailPointContext context, SimpleDateFormat sdf, Object[] objArray)
            throws GeneralException {
        String type = (String) objArray[0];
        String targetID = (String) objArray[1];
        String identityRequestId = (String) objArray[2];
        Date createdDate = (Date) objArray[3];
        CompletionStatus identityRequestCompletionStatus = (CompletionStatus) objArray[4];
        Date endDate = (Date) objArray[5];
        String requesterDisplayName = (String) objArray[6];
        String requesterId = (String) objArray[7];

        String identityRequestCompletionStatusString = identityRequestCompletionStatus != null
                ? identityRequestCompletionStatus.toString()
                : "Pending";

        String taskResultId = "";
        String taskResultName = "";
        String taskResultStatus = "";
        String taskResultMessage = "";
        String targetName = "";
        String targetDisplayName = "";

        IdentityRequest identityRequest = context.getObjectByName(IdentityRequest.class, identityRequestId);
        if (identityRequest != null) {
            Attributes<String, Object> identityRequestAttributes = identityRequest.getAttributes();
            if (identityRequestAttributes != null && identityRequestAttributes.containsKey("taskResultId")) {
                taskResultId = identityRequestAttributes.getString("taskResultId");
            }
            context.decache(identityRequest);
        }

        if (Util.isNotNullOrEmpty(taskResultId)) {
            TaskResult eventTaskResult = context.getObjectById(TaskResult.class, taskResultId);
            if (eventTaskResult != null) {
                taskResultName = eventTaskResult.getName();
                taskResultStatus = eventTaskResult.getCompletionStatus() != null
                        ? eventTaskResult.getCompletionStatus().toString()
                        : "Running";
                List<?> msgs = eventTaskResult.getMessages();
                if (msgs != null && !msgs.isEmpty()) {
                    Object firstMsg = msgs.get(0);
                    if (firstMsg != null) {
                        taskResultMessage = firstMsg.toString();
                    }
                }
                context.decache(eventTaskResult);
            }
        }

        if (Util.isNotNullOrEmpty(targetID)) {
            Identity targetIdentity = context.getObjectById(Identity.class, targetID);
            if (targetIdentity != null) {
                targetName = targetIdentity.getName();
                targetDisplayName = targetIdentity.getDisplayableName();
                context.decache(targetIdentity);
            }
        }

        String dataToHash = type + targetID + String.valueOf(createdDate.getTime())
                + (endDate != null ? String.valueOf(endDate.getTime()) : "");
        String uniqueHash = computeSha1Hex(dataToHash);
        String durationMs = (endDate != null && createdDate != null)
                ? String.valueOf(Math.max(0L, endDate.getTime() - createdDate.getTime()))
                : "";

        Map<String, String> oneEvent = new HashMap<String, String>();
        oneEvent.put("type", type);
        oneEvent.put("targetName", targetName);
        oneEvent.put("targetDisplayName", targetDisplayName);
        oneEvent.put("targetId", targetID);
        oneEvent.put("requesterDisplayName", requesterDisplayName);
        oneEvent.put("requesterId", requesterId);
        oneEvent.put("identityRequestId", identityRequestId);
        oneEvent.put("createdDate", sdf.format(createdDate));
        oneEvent.put("endDate", (endDate != null ? sdf.format(endDate) : ""));
        oneEvent.put("durationMs", durationMs);
        oneEvent.put("uniqueHash", uniqueHash);
        oneEvent.put("taskResultId", taskResultId);
        oneEvent.put("taskResultName", taskResultName);
        oneEvent.put("taskResultStatus", taskResultStatus);
        oneEvent.put("taskResultMessage", taskResultMessage);
        oneEvent.put("identityRequestCompletionStatusString", identityRequestCompletionStatusString);
        return oneEvent;
    }

    @GET
    @Path("getEventsCountPerDayForAYear")
    @Produces({ "application/json" })
    public Map<String, List<Map<String, String>>> getEventsCountPerDayForAYear(@QueryParam("event") String event,
            @QueryParam("year") String year,
            @DefaultValue("UTC") @QueryParam("timeZone") String timeZone) throws Exception {
        String selfUserId = authorizeAndGetSelfFilterUserId();

        SailPointContext context = getContext();
        log.debug("Starting getEventsCountPerDayForAYear Method");
        log.debug("event - " + event);
        log.debug("year - " + year);
        log.debug("timeZone - " + timeZone);

        ZoneId zoneId = resolveZoneId(timeZone);
        int yearInt = Integer.parseInt(year);

        java.time.ZonedDateTime startZdt = java.time.ZonedDateTime.of(yearInt, 1, 1, 0, 0, 0, 0, zoneId);
        java.time.ZonedDateTime endZdt = java.time.ZonedDateTime.of(yearInt, 12, 31, 23, 59, 59, 999000000, zoneId);

        long startDateLong = startZdt.toInstant().toEpochMilli();
        long endDateLong = endZdt.toInstant().toEpochMilli();
        long offsetMs = zoneId.getRules().getOffset(startZdt.toInstant()).getTotalSeconds() * 1000L;

        return executeDailyCountQuery(context, event, startDateLong, endDateLong, offsetMs, selfUserId);
    }

    @GET
    @Path("getEventsCountPerDayForAMonth")
    @Produces({ "application/json" })
    public Map<String, List<Map<String, String>>> getEventsCountPerDayForAMonth(@QueryParam("event") String event,
            @QueryParam("year") String year, @QueryParam("month") String month,
            @DefaultValue("UTC") @QueryParam("timeZone") String timeZone) throws Exception {
        String selfUserId = authorizeAndGetSelfFilterUserId();

        log.debug("Starting getEventsCountPerDayForAMonth Method");
        log.debug("event - " + event);
        log.debug("year - " + year);
        log.debug("month - " + month);
        log.debug("timeZone - " + timeZone);

        int yearInt = Integer.parseInt(year);
        int monthInt = Integer.parseInt(month);

        if (monthInt < 1 || monthInt > 12) {
            throw new IllegalArgumentException("Month must be between 1 and 12");
        }

        ZoneId zoneId = resolveZoneId(timeZone);
        java.time.ZonedDateTime startZdt = java.time.ZonedDateTime.of(yearInt, monthInt, 1, 0, 0, 0, 0, zoneId);
        java.time.ZonedDateTime endZdt = startZdt.plusMonths(1).minusNanos(1);

        long startDateLong = startZdt.toInstant().toEpochMilli();
        long endDateLong = endZdt.toInstant().toEpochMilli();
        long offsetMs = zoneId.getRules().getOffset(startZdt.toInstant()).getTotalSeconds() * 1000L;

        SailPointContext context = getContext();
        return executeDailyCountQuery(context, event, startDateLong, endDateLong, offsetMs, selfUserId);
    }

    private ZoneId resolveZoneId(String timeZone) {
        if (Util.isNullOrEmpty(timeZone)) {
            return java.time.ZoneOffset.UTC;
        }
        try {
            return ZoneId.of(timeZone.trim());
        } catch (Exception e) {
            log.warn("Invalid timeZone '" + timeZone + "', falling back to UTC");
            return java.time.ZoneOffset.UTC;
        }
    }

    private Map<String, List<Map<String, String>>> executeDailyCountQuery(SailPointContext context, String event,
            long startDateLong, long endDateLong, long offsetMs, String selfUserId) throws Exception {

        SimpleDateFormat sdf = new SimpleDateFormat("dd/MM/yyyy 'at' hh:mm:ss a z");
        sdf.setTimeZone(TimeZone.getTimeZone("UTC"));

        Map<String, List<Map<String, String>>> returnMap = new HashMap<String, List<Map<String, String>>>();
        List<Map<String, String>> events = new ArrayList<Map<String, String>>();

        Connection con = context.getJdbcConnection();
        PreparedStatement ps = null;
        ResultSet rs = null;

        try {
            DatabaseMetaData metaData = con.getMetaData();
            String dbName = metaData.getDatabaseProductName().toLowerCase();
            String dayBucketExpr;

            if (dbName.contains("oracle") || dbName.contains("mysql") || dbName.contains("mariadb")
                    || dbName.contains("postgresql") || dbName.contains("db2")) {
                dayBucketExpr = "((created + ?) - MOD((created + ?), 86400000))";
            } else if (dbName.contains("microsoft") || dbName.contains("sql server")) {
                dayBucketExpr = "((created + ?) - ((created + ?) % 86400000))";
            } else {
                throw new RuntimeException("Unsupported database: " + dbName);
            }

            boolean hasSelfFilter = Util.isNotNullOrEmpty(selfUserId);
            String selfClause = hasSelfFilter ? " AND (target_id = ? OR requester_id = ?) " : "";

            String sql = "SELECT request_day, completion_status, COUNT(*) AS total_requests "
                    + "FROM ( "
                    + "  SELECT " + dayBucketExpr + " AS request_day, completion_status "
                    + "  FROM spt_identity_request "
                    + "  WHERE type = ? AND created >= ? AND created <= ? " + selfClause
                    + ") t "
                    + "GROUP BY request_day, completion_status "
                    + "ORDER BY request_day DESC, completion_status";

            ps = con.prepareStatement(sql);
            ps.setLong(1, offsetMs);
            ps.setLong(2, offsetMs);
            ps.setString(3, event);
            ps.setLong(4, startDateLong);
            ps.setLong(5, endDateLong);
            if (hasSelfFilter) {
                ps.setString(6, selfUserId);
                ps.setString(7, selfUserId);
            }

            rs = ps.executeQuery();
            while (rs.next()) {
                long requestDay = rs.getLong("request_day");
                String completionStatus = rs.getString("completion_status");
                int totalRequests = rs.getInt("total_requests");
                Date requestDayDate = new Date(requestDay);

                Map<String, String> oneEvent = new HashMap<String, String>();
                oneEvent.put("type", event);
                oneEvent.put("createdDate", sdf.format(requestDayDate));
                oneEvent.put("identityRequestCompletionStatusString", completionStatus);
                oneEvent.put("count", String.valueOf(totalRequests));

                log.debug(oneEvent);
                events.add(oneEvent);
            }
        } finally {
            if (rs != null) rs.close();
            if (ps != null) ps.close();
            if (con != null) con.close();
        }

        returnMap.put(event, events);
        return returnMap;
    }

    @GET
    @Path("getEventYears")
    @Produces({ "application/json" })
    public List<Integer> getEventYears(@QueryParam("event") String event,
            @DefaultValue("UTC") @QueryParam("timeZone") String timeZone) throws Exception {
        String selfUserId = authorizeAndGetSelfFilterUserId();
        List<Integer> years = new ArrayList<Integer>();
        if (Util.isNullOrEmpty(event)) {
            return years;
        }

        ZoneId zoneId = resolveZoneId(timeZone);
        SailPointContext context = getContext();

        QueryOptions maxQo = buildEventBaseQuery(event, selfUserId);
        maxQo.add(Filter.notnull("created"));
        maxQo.addOrdering("created", false);
        maxQo.setResultLimit(1);
        Date maxCreated = fetchSingleCreatedDate(context, maxQo);
        if (maxCreated == null) {
            return years;
        }

        QueryOptions minQo = buildEventBaseQuery(event, selfUserId);
        minQo.add(Filter.notnull("created"));
        minQo.addOrdering("created", true);
        minQo.setResultLimit(1);
        Date minCreated = fetchSingleCreatedDate(context, minQo);
        if (minCreated == null) {
            return years;
        }

        int minYear = minCreated.toInstant().atZone(zoneId).getYear();
        int maxYear = maxCreated.toInstant().atZone(zoneId).getYear();

        if (minYear == maxYear) {
            years.add(maxYear);
            return years;
        }

        for (int year = maxYear; year >= minYear; year--) {
            Date startDateObj = Date.from(java.time.ZonedDateTime
                    .of(year, 1, 1, 0, 0, 0, 0, zoneId)
                    .toInstant());
            Date endDateObj = Date.from(java.time.ZonedDateTime
                    .of(year, 12, 31, 23, 59, 59, 999000000, zoneId)
                    .toInstant());

            QueryOptions checkQo = buildEventBaseQuery(event, selfUserId);
            checkQo.add(Filter.ge("created", startDateObj));
            checkQo.add(Filter.le("created", endDateObj));
            checkQo.setResultLimit(1);

            if (fetchSingleCreatedDate(context, checkQo) != null) {
                years.add(year);
            }
        }

        return years;
    }

    private QueryOptions buildEventBaseQuery(String event, String selfUserId) {
        QueryOptions qo = new QueryOptions();
        qo.add(Filter.eq("type", event));
        qo.add(Filter.or(Filter.eq("targetClass", "Identity"),
                Filter.eq("targetClass", "sailpoint.object.Identity")));
        if (Util.isNotNullOrEmpty(selfUserId)) {
            qo.add(Filter.or(Filter.eq("targetId", selfUserId), Filter.eq("requesterId", selfUserId)));
        }
        return qo;
    }

    private Date fetchSingleCreatedDate(SailPointContext context, QueryOptions qo) throws GeneralException {
        Iterator<Object[]> it = context.search(IdentityRequest.class, qo, "created");
        try {
            if (it.hasNext()) {
                Object[] row = (Object[]) it.next();
                if (row.length > 0 && row[0] instanceof Date) {
                    return (Date) row[0];
                }
            }
            return null;
        } finally {
            Util.flushIterator(it);
        }
    }

    @GET
    @Path("getEventMetrics")
    @Produces({ "application/json" })
    public Map<String, Object> getEventMetrics(@QueryParam("event") String event,
            @QueryParam("year") int year,
            @DefaultValue("UTC") @QueryParam("timeZone") String timeZone) throws Exception {
        String selfUserId = authorizeAndGetSelfFilterUserId();
        Map<String, Object> metrics = new HashMap<String, Object>();
        long totalDurationMs = 0L;
        long completedCount = 0L;
        long stuckPendingCount = 0L;

        if (Util.isNullOrEmpty(event) || year <= 0) {
            metrics.put("avgDurationMs", 0L);
            metrics.put("completedCount", 0L);
            metrics.put("stuckPendingCount", 0L);
            return metrics;
        }

        ZoneId zoneId = resolveZoneId(timeZone);
        Date startDateObj = Date.from(java.time.ZonedDateTime.of(year, 1, 1, 0, 0, 0, 0, zoneId).toInstant());
        Date endDateObj = Date.from(java.time.ZonedDateTime.of(year, 12, 31, 23, 59, 59, 999000000, zoneId).toInstant());
        long stuckCutoffMs = System.currentTimeMillis() - 86400000L;

        SailPointContext context = getContext();
        QueryOptions qo = buildEventBaseQuery(event, selfUserId);
        qo.add(Filter.ge("created", startDateObj));
        qo.add(Filter.le("created", endDateObj));

        Iterator<Object[]> it = context.search(IdentityRequest.class, qo, "created, endDate, completionStatus");
        try {
            while (it.hasNext()) {
                Object[] row = (Object[]) it.next();
                Date created = (Date) row[0];
                Date endDate = (Date) row[1];
                CompletionStatus cs = (CompletionStatus) row[2];

                if (created != null && endDate != null && endDate.getTime() >= created.getTime()) {
                    totalDurationMs += (endDate.getTime() - created.getTime());
                    completedCount++;
                }
                if ((cs == null || cs == CompletionStatus.Pending || cs == CompletionStatus.Incomplete)
                        && created != null && created.getTime() < stuckCutoffMs) {
                    stuckPendingCount++;
                }
            }
        } finally {
            Util.flushIterator(it);
        }

        long avgDurationMs = completedCount > 0 ? (totalDurationMs / completedCount) : 0L;
        metrics.put("avgDurationMs", avgDurationMs);
        metrics.put("completedCount", completedCount);
        metrics.put("stuckPendingCount", stuckPendingCount);
        return metrics;
    }

    private String computeSha1Hex(String dataToHash) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-1");
            byte[] hash = digest.digest(dataToHash.getBytes());
            StringBuilder hexString = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                hexString.append(String.format("%02X", b));
            }
            return hexString.toString();
        } catch (NoSuchAlgorithmException e) {
            log.error("Error generating SHA-1 hash: " + e.getMessage());
            e.printStackTrace();
            return "";
        }
    }
}